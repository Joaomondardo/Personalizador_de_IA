"""Caso de uso "consultar a base" do chat de teste (contrato 1.1): uma pergunta, os trechos usados e descartados e uma resposta.

Mesma busca da ferramenta do agente (`buscar_na_base`), sem agente, sem memória e sem ferramentas. Sem trecho acima do corte o modelo
de resposta NÃO é chamado. Nunca levanta: toda falha vira `status = "falha"` com um código curto. O log leva só ids, contagens e
status; a pergunta, a resposta, o texto dos trechos e a chave nunca.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable

from ..domain.consulta_base import ConsumoConsulta, EntradaConsultaBase, SaidaConsultaBase, TrechoConsultado
from ..domain.erros import (
    CODIGO_ERRO_INTERNO,
    CODIGO_ERRO_PROVEDOR,
    EmbeddingIndisponivel,
    ErroExecucao,
    ErroInterno,
    ErroRespostaBase,
    FalhaEmbedding,
    TempoEsgotado,
)
from ..domain.tipos import MOTOR_DEMONSTRACAO
from ..domain.resposta_base import (
    MAX_CARACTERES_RESPOSTA,
    TEXTO_NAO_ENCONTRADO,
    cortar_resposta,
    e_frase_sem_resposta,
    montar_pedido,
)
from .busca_base import ResultadoBusca, buscar_na_base
from .portas import CatalogoEmbeddings, PedidoResposta, RegistroExecucoes, RepositorioConhecimento, ResponderBase
from .resolucao_modelo import NOME_MODELO_DEMONSTRACAO, ResolvedorModelo

STATUS_OK = "ok"
STATUS_FALHA = "falha"
CODIGO_EMBEDDING_INDISPONIVEL = "embedding_indisponivel"
# Parte do prazo reservada para o painel receber a resposta antes de ele mesmo desistir.
MARGEM_CHAMADA_S = 1.0
PRAZO_MINIMO_CHAMADA_S = 2.0


@dataclass
class _Andamento:
    """O que a thread de trabalho já sabe. Só o essencial: nada de texto de pergunta, resposta ou trecho em log."""

    busca: ResultadoBusca | None = None
    tokens_entrada: int = 0
    tokens_saida: int = 0
    chamadas_modelo: int = 0
    resposta: str = ""
    motivo: str | None = None
    erro_tipo: str | None = None
    codigo_falha: str | None = None
    # Evita que a thread abandonada (prazo estourado) altere o que já foi devolvido.
    encerrado: bool = field(default=False)


class ConsultarBase:
    def __init__(
        self,
        *,
        modo_motor: str,
        resolvedor: ResolvedorModelo,
        conhecimento: RepositorioConhecimento,
        embeddings: CatalogoEmbeddings,
        responder: ResponderBase,
        registro: RegistroExecucoes,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self._modo_motor = modo_motor
        self._demonstracao = modo_motor == MOTOR_DEMONSTRACAO
        self._resolvedor = resolvedor
        self._conhecimento = conhecimento
        self._embeddings = embeddings
        self._responder = responder
        self._registro = registro
        self._relogio = relogio

    def consultar(self, entrada: EntradaConsultaBase, request_id: str) -> SaidaConsultaBase:
        inicio = self._relogio()
        prazo = inicio + entrada.tempo_limite_s
        andamento = _Andamento()
        try:
            _rodar_com_prazo(lambda: self._trabalhar(entrada, prazo, andamento), prazo - self._relogio())
        except ErroExecucao as erro:
            andamento.codigo_falha = erro.codigo
            andamento.motivo = erro.motivo or None
            if isinstance(erro, ErroRespostaBase):
                andamento.tokens_entrada, andamento.tokens_saida = erro.tokens_entrada, erro.tokens_saida
                andamento.chamadas_modelo = 1 if erro.chamou_modelo else 0
        except EmbeddingIndisponivel:
            andamento.codigo_falha = CODIGO_EMBEDDING_INDISPONIVEL
            andamento.motivo = "embedding_indisponivel"
        except FalhaEmbedding:
            andamento.codigo_falha = CODIGO_ERRO_PROVEDOR
            andamento.motivo = "embedding_falhou"
        except Exception as erro:
            andamento.codigo_falha = CODIGO_ERRO_INTERNO
            andamento.erro_tipo = type(erro).__name__  # nunca a mensagem: ela pode trazer texto da pergunta
        finally:
            andamento.encerrado = True
        saida = self._montar_saida(entrada, andamento, int((self._relogio() - inicio) * 1000))
        self._registrar(entrada, request_id, saida, andamento)
        return saida

    # ---------- trabalho (roda numa thread com prazo) ----------

    def _trabalhar(self, entrada: EntradaConsultaBase, prazo: float, andamento: _Andamento) -> None:
        acesso = self._resolvedor.acesso(
            provedor_id=entrada.provedor_id, provedor_tipo=entrada.provedor_tipo, tenant_id=entrada.tenant_id
        )
        busca = buscar_na_base(
            self._conhecimento, self._embeddings, acesso.chave, entrada.tenant_id, [entrada.revisao_id], entrada.pergunta
        )
        if not busca.revisao_encontrada:
            # Revisão de outra empresa ou inexistente: nada foi buscado. O painel só manda revisão da base da própria empresa.
            raise ErroInterno("revisao_inexistente")
        andamento.busca = busca
        if not busca.usados:
            andamento.resposta = TEXTO_NAO_ENCONTRADO  # sem trecho acima do corte, o modelo de resposta nem é chamado
            return

        trechos = tuple(achado.trecho for achado in busca.usados)
        sistema, usuario = montar_pedido(entrada.pergunta, trechos)
        prazo_chamada = max(PRAZO_MINIMO_CHAMADA_S, prazo - self._relogio() - MARGEM_CHAMADA_S)
        resultado = self._responder.responder(
            PedidoResposta(
                sistema=sistema, usuario=usuario, trechos=trechos, fabrica=acesso.fabrica, chave=acesso.chave,
                modelo=entrada.modelo, esforco=entrada.esforco, temperatura=entrada.temperatura,
                limite_tokens=entrada.limite_tokens_resposta, prazo_s=prazo_chamada,
            )
        )
        if andamento.encerrado:
            return  # prazo estourado: a resposta chegou tarde demais para o painel
        andamento.tokens_entrada, andamento.tokens_saida = resultado.tokens_entrada, resultado.tokens_saida
        andamento.chamadas_modelo = 1 if resultado.chamou_modelo else 0
        texto = cortar_resposta(resultado.texto, MAX_CARACTERES_RESPOSTA)
        if not texto:
            raise ErroRespostaBase(
                "resposta_vazia", tokens_entrada=resultado.tokens_entrada, tokens_saida=resultado.tokens_saida,
                chamou_modelo=resultado.chamou_modelo,
            )
        andamento.resposta = TEXTO_NAO_ENCONTRADO if e_frase_sem_resposta(texto) else texto

    # ---------- saída e log ----------

    def _montar_saida(self, entrada: EntradaConsultaBase, a: _Andamento, duracao_ms: int) -> SaidaConsultaBase:
        falhou = a.codigo_falha is not None
        busca = a.busca
        modelo_embedding = busca.modelos_embedding[0] if busca and busca.modelos_embedding else None
        trechos: list[TrechoConsultado] = []
        if busca is not None:
            todos = [(achado, True) for achado in busca.usados] + [(achado, False) for achado in busca.descartados]
            todos.sort(key=lambda par: par[0].trecho.similaridade, reverse=True)
            trechos = [
                TrechoConsultado(
                    item_id=achado.trecho.item_id, tipo=achado.trecho.tipo_fonte, nome=achado.trecho.nome_fonte,
                    texto=achado.trecho.texto, similaridade=achado.trecho.similaridade, faixa=achado.faixa, usado=usado,
                )
                for achado, usado in todos
            ]
        if self._demonstracao:
            modelo = NOME_MODELO_DEMONSTRACAO
        elif a.chamadas_modelo:
            modelo = entrada.modelo
        else:
            modelo = modelo_embedding or entrada.modelo
        return SaidaConsultaBase(
            status=STATUS_FALHA if falhou else STATUS_OK,
            encontrou=bool(busca and busca.usados) and not falhou,
            resposta="" if falhou else a.resposta,
            trechos=trechos,
            modelo_embedding=modelo_embedding,
            consumo=ConsumoConsulta(
                modelo=modelo, tokens_entrada=a.tokens_entrada, tokens_saida=a.tokens_saida,
                chamadas_modelo=a.chamadas_modelo, duracao_ms=duracao_ms,
            ),
            codigo_falha=a.codigo_falha,
            demonstracao=self._demonstracao,
        )

    def _registrar(self, entrada: EntradaConsultaBase, request_id: str, saida: SaidaConsultaBase, a: _Andamento) -> None:
        campos: dict[str, Any] = {
            "evento": "consulta_base",
            "request_id": request_id,
            "tenant_id": entrada.tenant_id,
            "revisao_id": entrada.revisao_id,
            "provedor_id": entrada.provedor_id,
            "modo_motor": self._modo_motor,
            "status": saida.status,
            "codigo_falha": saida.codigo_falha,
            "trechos_usados": len(a.busca.usados) if a.busca else 0,
            "trechos_descartados": len(a.busca.descartados) if a.busca else 0,
            "modelo_embedding": saida.modelo_embedding,
            "tokens_entrada": saida.consumo.tokens_entrada,
            "tokens_saida": saida.consumo.tokens_saida,
            "chamadas_modelo": saida.consumo.chamadas_modelo,
            "duracao_ms": saida.consumo.duracao_ms,
        }
        if a.motivo:
            campos["motivo"] = a.motivo
        if a.erro_tipo:
            campos["erro_tipo"] = a.erro_tipo
        try:
            self._registro.registrar(campos)
        except Exception:
            pass  # falha de log nunca derruba a resposta


def _rodar_com_prazo(trabalho: Callable[[], None], prazo_s: float) -> None:
    """Roda em outra thread e desiste no prazo (a thread é abandonada; o cliente HTTP do modelo tem timeout próprio)."""
    caixa: dict[str, BaseException] = {}

    def alvo() -> None:
        try:
            trabalho()
        except BaseException as erro:  # devolvido para a thread da requisição
            caixa["erro"] = erro

    thread = threading.Thread(target=alvo, name="motor-consulta-base", daemon=True)
    thread.start()
    thread.join(max(0.0, prazo_s))
    if thread.is_alive():
        raise TempoEsgotado("tempo_limite")
    if "erro" in caixa:
        raise caixa["erro"]
