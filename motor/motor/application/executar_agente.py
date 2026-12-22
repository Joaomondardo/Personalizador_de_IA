"""Caso de uso "executar agente" (spec 6.3): uma mensagem recebida, uma resposta com consumo."""

from __future__ import annotations

import logging
import threading
import time
import traceback
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable

from ..domain.conversa import identificador_conversa, modo_memoria_efetivo
from ..domain.dados_empresa import fuso_da_execucao, injetar_dados_empresa
from ..domain.detalhes import limitar_detalhes
from ..domain.datas import injetar_momento
from ..domain.erros import ErroExecucao, ErroInterno, ErroProvedor, SnapshotRecusado, TempoEsgotado
from ..domain.formatacao import (
    MAX_CARACTERES_MENSAGEM,
    MAX_CARACTERES_ORIGINAL,
    MOTIVO_ATENDIMENTO_ENCERRADO,
    MOTIVO_ERRO_INTERNO,
    MOTIVO_MANIFESTO_INVALIDO,
    MOTIVO_RESPOSTA_CURTA,
    MOTIVO_RESPOSTA_LONGA,
    MOTIVO_SEM_RESPOSTA,
    MOTIVO_TEMPO_ESGOTADO,
    PRAZO_FORMATADOR_S,
    ErroFormatacao,
    motivo_saida_invalida,
    resposta_curta_simples,
    validar_saida,
)
from ..domain.limites import ControleLimites
from ..domain.retencao import ACOES_QUE_ENCERRAM
from ..domain.situacao_atual import AVISO_ATENDIMENTO_NOVO, acrescentar_linha, injetar_situacao_da_equipe, tem_saudacao
from ..domain.tipos import (
    MEMORIA_CONTATO,
    MEMORIA_SESSAO,
    MODO_PRODUCAO,
    MODO_TESTE,
    MOTOR_DEMONSTRACAO,
    Consumo,
    ConsumoFormatacao,
    Detalhes,
    EntradaExecucao,
    Manifesto,
    SaidaExecucao,
    SaidaFormatacao,
)
from .ferramentas import FerramentasExecucao
from .portas import (
    ApagadorMemoria,
    CatalogoEmbeddings,
    ExecutorAgente,
    FormatadorMensagens,
    GatewayAcoes,
    RegistroExecucoes,
    RepositorioAtividade,
    RepositorioConhecimento,
    RepositorioSnapshot,
)
from .resolucao_modelo import NOME_MODELO_DEMONSTRACAO, ResolvedorModelo
from .travas import TravasPorConversa

LOGGER = logging.getLogger("motor")

PREFIXO_DEMONSTRACAO = "[Demonstração] "
STATUS_OK = "ok"
STATUS_FALHA = "falha"


class ExecutarAgente:
    def __init__(
        self,
        *,
        modo_motor: str,
        snapshots: RepositorioSnapshot,
        resolvedor: ResolvedorModelo,
        conhecimento: RepositorioConhecimento,
        embeddings: CatalogoEmbeddings,
        gateway: GatewayAcoes,
        executor: ExecutorAgente,
        registro: RegistroExecucoes,
        formatador: FormatadorMensagens,
        prazo_formatador_s: float = PRAZO_FORMATADOR_S,
        relogio: Callable[[], float] = time.monotonic,
        agora: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
        travas: TravasPorConversa | None = None,
        atividade: RepositorioAtividade | None = None,
        memoria: ApagadorMemoria | None = None,
    ) -> None:
        self._demonstracao = modo_motor == MOTOR_DEMONSTRACAO
        self._modo_motor = modo_motor
        self._snapshots = snapshots
        self._resolvedor = resolvedor
        self._conhecimento = conhecimento
        self._embeddings = embeddings
        self._gateway = gateway
        self._executor = executor
        self._registro = registro
        self._formatador = formatador
        self._prazo_formatador_s = prazo_formatador_s
        self._relogio = relogio
        self._agora = agora
        # A limpeza de retenção usa a mesma instância de travas (uma só mexe no thread de cada vez).
        self._travas = travas or TravasPorConversa()
        self._atividade = atividade
        self._memoria = memoria

    def executar(self, entrada: EntradaExecucao, request_id: str) -> SaidaExecucao:
        """Nunca levanta exceção: toda falha vira `status = "falha"` com o código do contrato."""
        inicio = self._relogio()
        estado: dict[str, Any] = {"modelo": "", "controle": None, "ferramentas": None, "manifesto": None, "resolvido": None}
        resposta = ""
        erro: ErroExecucao | None = None
        erro_tipo: str | None = None
        erro_local: str | None = None
        try:
            resposta = self._executar(entrada, request_id, estado)
        except ErroExecucao as falha:
            erro = falha
        except Exception as inesperado:  # qualquer outra exceção é erro interno
            erro = ErroInterno("excecao_inesperada")
            # Só o tipo e o local: a mensagem da exceção pode conter conteúdo sensível.
            erro_tipo = type(inesperado).__name__
            erro_local = _local_do_erro(inesperado)

        # Segundo modelo: DEPOIS da resposta final e fora do prazo do agente, para um formatador lento nunca descartar uma resposta pronta.
        ferramentas_usadas: FerramentasExecucao | None = estado["ferramentas"]
        if erro is not None:
            resultado_formatacao = self._sem_formatar(estado)
        elif _resposta_descartada(ferramentas_usadas):
            # Atendimento encerrado (transferido ou concluído), ou encerramento que falhou depois da despedida: a resposta final é descartada
            # (pelo painel, e abaixo pelo motor), então o segundo modelo nem é chamado.
            resultado_formatacao = self._sem_formatar(estado, MOTIVO_ATENDIMENTO_ENCERRADO)
        else:
            resultado_formatacao = self._formatar(estado, resposta, entrada, request_id)

        controle: ControleLimites | None = estado["controle"]
        ferramentas: FerramentasExecucao | None = estado["ferramentas"]
        uso = resultado_formatacao.uso
        consumo = Consumo(
            modelo=estado["modelo"],
            tokens_entrada=(controle.tokens_entrada if controle else 0) + (uso.tokens_entrada if uso else 0),
            tokens_saida=(controle.tokens_saida if controle else 0) + (uso.tokens_saida if uso else 0),
            chamadas_modelo=(controle.chamadas_modelo if controle else 0) + (1 if uso else 0),
            duracao_ms=int((self._relogio() - inicio) * 1000),
            formatacao=uso,
            tokens_entrada_cache=controle.tokens_entrada_cache if controle else 0,
        )
        # Teste e produção (15/12/2026): o painel guarda os detalhes de produção cifrados no rastro da conversa
        # (docs/arquitetura/rastro-conversas-e-retencao.md). Nunca vão a log. Limitados como no rastro do painel (30 + 30, 8.000
        # caracteres por item): o painel recusa corpo acima de 2.000.000 caracteres e o atendimento falharia.
        # Falha fechada: se a limpeza/limite lançar, `detalhes` sai vazio e a execução segue ok. Só o tipo da exceção vai a log.
        detalhes = Detalhes()
        if ferramentas:
            try:
                detalhes = limitar_detalhes(ferramentas.chamadas, ferramentas.trechos, entrada.contato.telefone, ferramentas.telefones_vistos)
            except Exception as falha_detalhes:
                detalhes = Detalhes()
                LOGGER.warning("detalhes_descartados request_id=%s erro_tipo=%s", request_id, type(falha_detalhes).__name__)
        mensagens = resultado_formatacao.mensagens
        if _falhou_apos_despedida(ferramentas_usadas):
            # A despedida já saiu e o encerramento falhou: o contato não pode receber mais nada, nem a resposta final do modelo. Garantia do motor,
            # que não depende de o modelo obedecer ao aviso fixo da ferramenta (o painel também fica em silêncio).
            resposta = ""
            mensagens = None
        if erro is None and self._demonstracao and resposta:
            resposta = PREFIXO_DEMONSTRACAO + resposta
            if mensagens:
                mensagens = [PREFIXO_DEMONSTRACAO + mensagens[0], *mensagens[1:]]
        saida = SaidaExecucao(
            status=STATUS_FALHA if erro else STATUS_OK,
            resposta="" if erro else resposta,
            # Ações já pedidas continuam na saída mesmo em falha: o painel precisa saber o que aconteceu.
            acoes=list(ferramentas.acoes) if ferramentas else [],
            fontes=list(ferramentas.fontes) if ferramentas and not erro else [],
            consumo=consumo,
            codigo_falha=erro.codigo if erro else None,
            demonstracao=self._demonstracao,
            detalhes=detalhes,
            mensagens=mensagens,
            formatacao=resultado_formatacao.saida,
        )
        self._registrar(entrada, request_id, saida, erro, erro_tipo, erro_local, resultado_formatacao.duracao_ms,
                        bool(estado["manifesto"] and estado["manifesto"].limite_tokens_ignorado), estado.get("memoria"),
                        bool(estado["manifesto"] and estado["manifesto"].memoria_modo == MEMORIA_CONTATO and estado.get("memoria") == MEMORIA_SESSAO),
                        bool(controle and controle.teto_ultrapassado and erro is None),
                        bool(estado["manifesto"] and estado["manifesto"].horario_ignorado))
        return saida

    # ---------- formatação da mensagem ----------

    @staticmethod
    def _sem_formatar(estado: dict[str, Any], motivo: str = MOTIVO_SEM_RESPOSTA) -> "_ResultadoFormatacao":
        """Execução que falhou (ou que encerrou o atendimento): não há resposta a formatar."""
        manifesto: Manifesto | None = estado["manifesto"]
        if manifesto is not None and (manifesto.formatacao is not None or manifesto.formatacao_invalida):
            return _ResultadoFormatacao(SaidaFormatacao("ignorada", motivo))
        return _ResultadoFormatacao(SaidaFormatacao("desligada"))

    def _formatar(self, estado: dict[str, Any], resposta: str, entrada: EntradaExecucao, request_id: str) -> "_ResultadoFormatacao":
        """Nunca levanta: qualquer problema devolve a resposta original (plano B), com o motivo em código curto."""
        manifesto: Manifesto | None = estado["manifesto"]
        resolvido = estado["resolvido"]
        if manifesto is None or resolvido is None:
            return _ResultadoFormatacao(SaidaFormatacao("desligada"))
        if manifesto.formatacao_invalida:
            return _ResultadoFormatacao(SaidaFormatacao("ignorada", MOTIVO_MANIFESTO_INVALIDO))
        config = manifesto.formatacao
        if config is None:
            return _ResultadoFormatacao(SaidaFormatacao("desligada"))
        if not resposta.strip():
            return _ResultadoFormatacao(SaidaFormatacao("ignorada", MOTIVO_SEM_RESPOSTA))
        if len(resposta) > MAX_CARACTERES_ORIGINAL:
            return _ResultadoFormatacao(SaidaFormatacao("ignorada", MOTIVO_RESPOSTA_LONGA))
        if resposta_curta_simples(resposta):
            return _ResultadoFormatacao(SaidaFormatacao("ignorada", MOTIVO_RESPOSTA_CURTA))

        inicio = self._relogio()
        uso: ConsumoFormatacao | None = None

        def somar(entrada: int, saida: int, chamou: bool) -> None:
            nonlocal uso
            if chamou:
                uso = ConsumoFormatacao(modelo=config.modelo, tokens_entrada=entrada, tokens_saida=saida)

        def chamar() -> Any:
            return self._formatador.formatar(
                resposta=resposta,
                instrucoes=config.instrucoes,
                fabrica=resolvido.fabrica,
                chave=resolvido.chave,
                modelo=config.modelo,
                esforco=config.esforco,
                temperatura=config.temperatura,
                prazo_s=self._prazo_formatador_s,
            )

        def pronto(saida: SaidaFormatacao, mensagens: list[str] | None = None) -> "_ResultadoFormatacao":
            return _ResultadoFormatacao(saida, mensagens, uso, int((self._relogio() - inicio) * 1000))

        try:
            resultado = _chamar_com_prazo(chamar, self._prazo_formatador_s, lambda r, e: self._registrar_tardia(entrada, request_id, r, e))
            somar(resultado.tokens_entrada, resultado.tokens_saida, resultado.chamou_modelo)
            regra = validar_saida(resposta, resultado.mensagens)
            if regra is not None:
                return pronto(SaidaFormatacao("falhou", motivo_saida_invalida(regra)))
            textos = [(m if isinstance(m, str) else m["texto"]).strip() for m in resultado.mensagens]
            # O prefixo de demonstração entra na 1ª mensagem: o limite de 4000 vale já com ele (senão o painel descartaria tudo).
            if self._demonstracao and len(PREFIXO_DEMONSTRACAO) + len(textos[0]) > MAX_CARACTERES_MENSAGEM:
                return pronto(SaidaFormatacao("falhou", motivo_saida_invalida("mensagem_longa")))
            return pronto(SaidaFormatacao("aplicada"), textos)
        except ErroFormatacao as falha:
            somar(falha.tokens_entrada, falha.tokens_saida, falha.chamou_modelo)
            return pronto(SaidaFormatacao("falhou", falha.codigo))
        except _PrazoDoFormatador:
            return pronto(SaidaFormatacao("falhou", MOTIVO_TEMPO_ESGOTADO))
        except Exception:
            return pronto(SaidaFormatacao("falhou", MOTIVO_ERRO_INTERNO))

    def _registrar_tardia(self, entrada: EntradaExecucao, request_id: str, resultado: Any, erro: BaseException | None) -> None:
        """O formatador abandonado por prazo terminou depois da resposta: o consumo dele não entra em `token_audits` (a resposta já
        saiu), mas fica registrado no log (só contagens, nunca texto)."""
        campos: dict[str, Any] = {"evento": "formatacao_tardia", "request_id": request_id, "tenant_id": entrada.tenant_id, "agente_id": entrada.agente_id}
        if erro is not None:
            campos["tokens_entrada"] = getattr(erro, "tokens_entrada", 0)
            campos["tokens_saida"] = getattr(erro, "tokens_saida", 0)
        else:
            campos["tokens_entrada"] = getattr(resultado, "tokens_entrada", 0)
            campos["tokens_saida"] = getattr(resultado, "tokens_saida", 0)
        try:
            self._registro.registrar(campos)
        except Exception:
            pass

    # ---------- passos ----------

    def _executar(self, entrada: EntradaExecucao, request_id: str, estado: dict[str, Any]) -> str:
        snapshot = self._snapshots.buscar(entrada.modo, entrada.snapshot_id)
        if snapshot is None:
            raise SnapshotRecusado("snapshot_nao_encontrado")
        if not snapshot.pertence_a(entrada.tenant_id, entrada.agente_id):
            raise SnapshotRecusado("snapshot_recusado")
        manifesto = Manifesto.de_dict(snapshot.execucao)
        estado["manifesto"] = manifesto
        estado["modelo"] = NOME_MODELO_DEMONSTRACAO if self._demonstracao else manifesto.modelo

        # Sem chave válida nada é executado: o erro sai daqui, antes de qualquer chamada ao modelo.
        modelo = self._resolvedor.resolver(manifesto, snapshot.tenant_id)
        estado["modelo"] = modelo.nome
        estado["resolvido"] = modelo

        controle = ControleLimites(
            teto_tokens=manifesto.teto_tokens, tempo_limite_s=manifesto.tempo_limite_s, relogio=self._relogio
        )
        estado["controle"] = controle
        ferramentas = FerramentasExecucao(
            entrada=entrada,
            manifesto=manifesto,
            request_id=request_id,
            chave_provedor=modelo.chave,
            controle=controle,
            conhecimento=self._conhecimento,
            embeddings=self._embeddings,
            gateway=self._gateway,
            agora=self._agora,
        )
        estado["ferramentas"] = ferramentas
        controle.houve_acao_com_efeito = ferramentas.houve_acao_com_efeito
        memoria_efetiva = modo_memoria_efetivo(entrada.modo, manifesto.memoria_modo, entrada.contato_id)
        conversa = identificador_conversa(
            entrada.modo,
            entrada.tenant_id,
            entrada.agente_id,
            entrada.conversa_id,
            memoria=manifesto.memoria_modo,
            contato_id=entrada.contato_id,
        )
        estado["memoria"] = memoria_efetiva

        # Data e hora reais entram só em tempo de execução (o prompt compilado é estático). No teste vale o relógio simulado do chat.
        simulado = entrada.agora if entrada.modo == MODO_TESTE else None
        # Dados ATUAIS da empresa (P3) entram antes da data. A data e a hora vão no fuso da empresa quando o painel o manda (Frente H),
        # para o agente comparar com o horário de funcionamento; sem ele, no fuso do manifesto (agentes publicados antes).
        prompt = injetar_dados_empresa(snapshot.prompt_compilado, entrada.empresa)
        momento = simulado or self._agora()
        prompt = injetar_momento(prompt, momento, fuso_da_execucao(entrada.empresa, manifesto.fuso))
        prompt = injetar_situacao_da_equipe(prompt, manifesto.horario, momento)
        # Só na memória por contato: por sessão, o atendimento novo já chega sem histórico.
        por_contato = memoria_efetiva == MEMORIA_CONTATO
        prompt_novo = acrescentar_linha(prompt, AVISO_ATENDIMENTO_NOVO) if por_contato and tem_saudacao(prompt) else None

        def trabalho() -> str:
            trava = self._travas.obter(conversa)
            with trava.trava:
                controle.verificar_prazo()  # pode ter esperado outra mensagem da mesma conversa
                self._registrar_atividade(conversa, entrada.tenant_id, memoria_efetiva)
                texto = self._executor.executar(
                    modelo=modelo.conversa,
                    prompt=prompt,
                    ferramentas=ferramentas.definicoes(),
                    identificador_conversa=conversa,
                    mensagem=entrada.mensagem,
                    controle=controle,
                    atendimento=entrada.conversa_id if por_contato else None,
                    prompt_atendimento_novo=prompt_novo,
                ).strip()
                # Depois de transferir ou concluir com sucesso o modelo pode não escrever nada (o painel descarta a resposta): não é falha.
                if not texto and not _resposta_descartada(ferramentas):
                    raise ErroProvedor("resposta_vazia")
                # Ainda sob a trava e só depois de o executor terminar: nenhuma escrita do checkpointer em curso.
                self._encerrar_memoria_da_sessao(conversa, entrada, memoria_efetiva, ferramentas)
                return texto

        return _rodar_com_prazo(trabalho, controle)

    def _registrar_atividade(self, thread_id: str, tenant_id: str, modo: str) -> None:
        """Marca o uso do thread para a retenção. Falha aqui não derruba a conversa: a varredura registra o que faltar."""
        if self._atividade is None:
            return
        try:
            self._atividade.registrar(thread_id, tenant_id, modo, self._agora())
        except Exception as erro:
            LOGGER.warning("atividade_falha", extra={"campos": {"evento": "atividade_falha", "erro_tipo": type(erro).__name__}})

    def _encerrar_memoria_da_sessao(
        self, thread_id: str, entrada: EntradaExecucao, memoria_efetiva: str, ferramentas: FerramentasExecucao
    ) -> None:
        """Por sessão, o atendimento encerrado pelo agente (transferido ou concluído de verdade) apaga a memória na hora.

        Em falha, o prazo de 24 h da retenção apaga depois. Nunca roda em teste nem no modo por contato.
        """
        if self._memoria is None or entrada.modo != MODO_PRODUCAO or memoria_efetiva != MEMORIA_SESSAO:
            return
        if not any(a.acao in ACOES_QUE_ENCERRAM and a.sucesso and not a.simulada for a in ferramentas.acoes):
            return
        try:
            self._memoria.delete_thread(thread_id)
            if self._atividade is not None:
                self._atividade.remover(thread_id)
        except Exception as erro:
            LOGGER.warning("memoria_encerramento_falha", extra={"campos": {"evento": "memoria_encerramento_falha", "erro_tipo": type(erro).__name__}})

    def _registrar(
        self,
        entrada: EntradaExecucao,
        request_id: str,
        saida: SaidaExecucao,
        erro: ErroExecucao | None,
        erro_tipo: str | None,
        erro_local: str | None,
        formatacao_duracao_ms: int = 0,
        limite_tokens_ignorado: bool = False,
        memoria: str | None = None,
        memoria_caiu_para_sessao: bool = False,
        teto_ultrapassado: bool = False,
        horario_ignorado: bool = False,
    ) -> None:
        campos: dict[str, Any] = {
            "evento": "execucao",
            "request_id": request_id,
            "tenant_id": entrada.tenant_id,
            "agente_id": entrada.agente_id,
            "snapshot_id": entrada.snapshot_id,
            "modo": entrada.modo,
            "modo_motor": self._modo_motor,
            "duracao_ms": saida.consumo.duracao_ms,
            "chamadas_modelo": saida.consumo.chamadas_modelo,
            "tokens_entrada": saida.consumo.tokens_entrada,
            "tokens_saida": saida.consumo.tokens_saida,
            "tokens_entrada_cache": saida.consumo.tokens_entrada_cache,  # só o número: parte da entrada lida do cache do provedor
            "acoes": len(saida.acoes),
            "status": saida.status,
            "codigo_falha": saida.codigo_falha,
        }
        # Formatação: só status, motivo em código, contagens e duração. Nunca texto de mensagem, instruções nem prompt.
        campos["formatacao_status"] = saida.formatacao.status
        if saida.formatacao.motivo:
            campos["formatacao_motivo"] = saida.formatacao.motivo
        if limite_tokens_ignorado:
            campos["limite_tokens_ignorado"] = True
        if horario_ignorado:
            campos["horario_ignorado"] = True  # `horario` do manifesto fora do contrato: ignorado, o agente atende sem o aviso (só o sinal)
        # Memória efetiva (`teste`, `sessao` ou `contato`); nunca o id do contato nem o thread.
        if memoria:
            campos["memoria"] = memoria
        if teto_ultrapassado:
            campos["teto_ultrapassado"] = True  # resposta entregue mesmo com o teto de tokens passado (sem conteúdo no log)
        if memoria_caiu_para_sessao:
            campos["memoria_sem_contato"] = True  # agente por contato, mas o evento não trouxe id de contato
        campos["n_mensagens"] = len(saida.mensagens) if saida.mensagens else 1
        if saida.consumo.formatacao is not None:
            campos["formatacao_tokens_entrada"] = saida.consumo.formatacao.tokens_entrada
            campos["formatacao_tokens_saida"] = saida.consumo.formatacao.tokens_saida
            campos["formatacao_duracao_ms"] = formatacao_duracao_ms
        if erro is not None and erro.motivo:
            campos["motivo"] = erro.motivo
        if erro_tipo:
            campos["erro_tipo"] = erro_tipo
            campos["erro_local"] = erro_local
        try:
            self._registro.registrar(campos)
        except Exception:
            pass  # falha de log nunca derruba a resposta


def _falhou_apos_despedida(ferramentas: FerramentasExecucao | None) -> bool:
    """Alguma ação de encerramento falhou depois de a despedida já ter saído para o contato (ou sem saber se saiu)?"""
    return ferramentas is not None and any(a.acao in ACOES_QUE_ENCERRAM and not a.sucesso and a.despedida_enviada for a in ferramentas.acoes)


def _resposta_descartada(ferramentas: FerramentasExecucao | None) -> bool:
    """A resposta final do modelo não vale nada: o atendimento foi encerrado com sucesso ou o encerramento falhou depois da despedida."""
    return _encerrou_com_sucesso(ferramentas) or _falhou_apos_despedida(ferramentas)


def _encerrou_com_sucesso(ferramentas: FerramentasExecucao | None) -> bool:
    """Alguma ação que encerra o atendimento teve sucesso (real ou simulada)? Aí a resposta final do modelo não vale nada."""
    return ferramentas is not None and any(a.acao in ACOES_QUE_ENCERRAM and a.sucesso for a in ferramentas.acoes)


def _local_do_erro(erro: BaseException) -> str:
    """Arquivo e linha dos últimos quadros, sem a mensagem da exceção."""
    quadros = traceback.extract_tb(erro.__traceback__)[-4:]
    return "; ".join(f"{q.filename.replace(chr(92), '/').rsplit('/', 1)[-1]}:{q.lineno}" for q in quadros)


def _rodar_com_prazo(trabalho: Callable[[], str], controle: ControleLimites) -> str:
    """Garante o tempo total da execução mesmo se uma chamada externa travar.

    O trabalho roda em outra thread; estourado o prazo, a execução é marcada como cancelada
    (nenhuma nova chamada ao modelo ou ferramenta começa) e a falha é devolvida na hora.
    Não há nova tentativa: uma execução nunca é repetida pelo motor (spec 6.7).
    """
    caixa: dict[str, Any] = {}

    def alvo() -> None:
        try:
            caixa["valor"] = trabalho()
        except BaseException as erro:  # devolvido para a thread da requisição
            caixa["erro"] = erro

    thread = threading.Thread(target=alvo, name="motor-execucao", daemon=True)
    thread.start()
    thread.join(max(0.0, controle.restante_s()))
    if thread.is_alive():
        controle.cancelar()
        raise TempoEsgotado("tempo_limite")
    if "erro" in caixa:
        raise caixa["erro"]
    return caixa["valor"]


class _PrazoDoFormatador(Exception):
    """O formatador não respondeu no prazo fixo."""


@dataclass
class _ResultadoFormatacao:
    saida: SaidaFormatacao
    mensagens: list[str] | None = None
    uso: ConsumoFormatacao | None = None
    duracao_ms: int = 0


def _chamar_com_prazo(trabalho: Callable[[], Any], prazo_s: float, ao_terminar_tarde: Callable[[Any, BaseException | None], None] | None = None) -> Any:
    """Roda o formatador em outra thread com prazo próprio e SEM nova tentativa; estourado, a thread é abandonada.

    Se ela terminar depois do prazo, `ao_terminar_tarde(valor, erro)` roda na própria thread (sem bloquear ninguém), para o consumo
    do formatador abandonado ficar ao menos no log.
    """
    caixa: dict[str, Any] = {}
    trava = threading.Lock()
    estado = {"abandonada": False}

    def alvo() -> None:
        valor: Any = None
        erro: BaseException | None = None
        try:
            valor = trabalho()
        except BaseException as falha:
            erro = falha
        with trava:
            if estado["abandonada"]:
                tarde = True
            else:
                tarde = False
                caixa["valor"], caixa["erro"] = valor, erro
        if tarde and ao_terminar_tarde is not None:
            try:
                ao_terminar_tarde(valor, erro)
            except Exception:
                pass

    thread = threading.Thread(target=alvo, name="motor-formatador", daemon=True)
    thread.start()
    thread.join(max(0.0, prazo_s))
    with trava:
        if "erro" not in caixa and "valor" not in caixa:
            estado["abandonada"] = True
            raise _PrazoDoFormatador()
    if caixa["erro"] is not None:
        raise caixa["erro"]
    return caixa["valor"]
