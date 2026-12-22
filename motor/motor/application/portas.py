"""Portas (interfaces) que a aplicação usa. As implementações ficam em `infrastructure/`."""

from __future__ import annotations

from contextlib import AbstractContextManager
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable, Protocol, Sequence

from ..domain.limites import ControleLimites
from ..domain.tipos import PedidoAcao, Provedor, ResultadoAcao, Snapshot, TrechoBase


class RepositorioSnapshot(Protocol):
    def buscar(self, modo: str, snapshot_id: str) -> Snapshot | None:
        """Snapshot da versão publicada (produção) ou do teste, ou `None` se não existir."""


class RepositorioProvedor(Protocol):
    def buscar(self, provedor_id: str) -> Provedor | None: ...


class RepositorioConhecimento(Protocol):
    def modelos_embedding(self, tenant_id: str, revisoes: Sequence[str]) -> dict[str, list[str]]:
        """Revisões do tenant agrupadas pelo modelo de embedding registrado em cada uma."""

    def buscar_trechos(self, tenant_id: str, revisoes: Sequence[str], vetor: Sequence[float]) -> list[TrechoBase]:
        """Busca vetorial do contrato, sempre filtrada por tenant e pelas revisões."""


class GatewayAcoes(Protocol):
    def pedir(self, pedido: PedidoAcao, tempo_limite_s: float) -> ResultadoAcao:
        """Pede a ação ao gateway do painel. Levanta `ErroGateway` se não houver resposta válida."""


class Decifrador(Protocol):
    def decifrar(self, credencial_cifrada: str) -> str: ...


class GeradorEmbedding(Protocol):
    similaridade_minima: float
    # Limiares do rótulo Alta/Média/Baixa na escala deste modelo (consulta de teste da base).
    faixa_alta: float
    faixa_media: float

    def gerar(self, texto: str) -> list[float]: ...


class CatalogoEmbeddings(Protocol):
    def obter(self, modelo_embedding: str, chave: str | None) -> GeradorEmbedding:
        """Gerador do modelo pedido. Levanta exceção se o modelo for desconhecido ou faltar chave."""


class FabricaModelos(Protocol):
    """Uma por tipo de provedor (Strategy). O objeto de conversa é opaco para a aplicação."""

    def criar_conversa(
        self,
        *,
        modelo: str,
        esforco: str | None,
        temperatura: float | None,
        chave: str | None,
        tempo_limite_s: float,
        limite_tokens: int | None = None,
        maximo_tokens: int | None = None,
        timeout_s: float | None = None,
        tentativas_extras: int | None = None,
    ) -> Any:
        """`limite_tokens`: limite do TEXTO visível da resposta (modelo de raciocínio recebe uma reserva a mais).
        `maximo_tokens`: teto bruto de saída (vale no lugar do anterior). `timeout_s` e `tentativas_extras`: da chamada HTTP."""


@dataclass(frozen=True)
class ResultadoFormatador:
    """O que o formatador devolve: as mensagens (ainda NÃO validadas) e o uso de tokens, se houve chamada a modelo."""

    mensagens: list[Any]
    tokens_entrada: int = 0
    tokens_saida: int = 0
    chamou_modelo: bool = False


class FormatadorMensagens(Protocol):
    """Segundo modelo (ou o determinístico da demonstração): reorganiza a resposta do agente em mensagens.

    Levanta `ErroFormatacao` (domínio) com o código do motivo. Quem chama valida a saída e aplica o prazo.
    """

    def formatar(
        self,
        *,
        resposta: str,
        instrucoes: str,
        fabrica: FabricaModelos,
        chave: str | None,
        modelo: str,
        esforco: str | None,
        temperatura: float | None,
        prazo_s: float,
    ) -> ResultadoFormatador: ...


@dataclass(frozen=True)
class PedidoResposta:
    """Tudo o que quem responde a consulta de teste da base precisa. Texto da pergunta, dos trechos e chave ficam fora do repr."""

    sistema: str = field(repr=False)
    usuario: str = field(repr=False)
    # Os trechos USADOS, do mais ao menos semelhante (o modo demonstração responde com o primeiro).
    trechos: tuple[TrechoBase, ...] = field(repr=False)
    fabrica: FabricaModelos
    chave: str | None = field(repr=False)
    modelo: str
    esforco: str | None
    temperatura: float | None
    limite_tokens: int
    prazo_s: float


@dataclass(frozen=True)
class ResultadoResposta:
    texto: str = field(repr=False)
    tokens_entrada: int = 0
    tokens_saida: int = 0
    chamou_modelo: bool = False


class ResponderBase(Protocol):
    """Gera a resposta da consulta de teste da base a partir dos trechos usados: uma chamada, sem ferramentas nem memória.

    Levanta `ErroRespostaBase` (domínio) com o motivo curto. Quem chama aplica o prazo total e o corte de tamanho.
    """

    def responder(self, pedido: PedidoResposta) -> ResultadoResposta: ...


@dataclass(frozen=True)
class ParametroFerramenta:
    nome: str
    descricao: str
    # Parâmetro opcional chega como texto vazio quando o modelo não o preenche (a ferramenta ignora o vazio).
    obrigatorio: bool = True
    # Valores aceitos, quando o parâmetro é uma escolha fechada: vão ao modelo como `enum` no esquema (a ferramenta confere de novo).
    opcoes: tuple[str, ...] = ()


@dataclass(frozen=True)
class DefinicaoFerramenta:
    """Ferramenta oferecida ao modelo, independente de biblioteca. Todos os parâmetros são texto."""

    nome: str
    descricao: str
    parametros: tuple[ParametroFerramenta, ...]
    executar: Callable[..., str]


class ExecutorAgente(Protocol):
    def executar(
        self,
        *,
        modelo: Any,
        prompt: str,
        ferramentas: Sequence[DefinicaoFerramenta],
        identificador_conversa: str,
        mensagem: str,
        controle: ControleLimites,
        atendimento: str | None = None,
        prompt_atendimento_novo: str | None = None,
    ) -> str:
        """Roda o loop modelo → ferramenta → modelo com a memória da conversa e devolve a resposta final.

        `atendimento` fica guardado junto da mensagem, só na memória. Se a memória mostrar que esta é a primeira mensagem de um atendimento
        novo, vale `prompt_atendimento_novo` no lugar de `prompt`. Os dois só vêm na memória por contato.

        Levanta `ErroExecucao` (domínio) ao atingir limite ou em erro do provedor.
        """


class RegistroExecucoes(Protocol):
    def registrar(self, campos: dict[str, Any]) -> None:
        """Uma linha de log por execução. Os campos nunca contêm mensagem, prompt, chave ou contato."""


class ApagadorMemoria(Protocol):
    def delete_thread(self, thread_id: str) -> None:
        """Apaga toda a memória do thread (o checkpointer do LangGraph já tem este método)."""


class RepositorioAtividade(Protocol):
    """Quando cada thread de memória foi usado pela última vez (tabela `motor.threads_atividade`)."""

    def registrar(self, thread_id: str, tenant_id: str, modo: str, em: datetime) -> None: ...

    def remover(self, thread_id: str) -> None: ...

    def registrar_orfaos(self, em: datetime, tenant_id: str | None = None) -> int:
        """Threads que têm memória mas nenhuma linha de atividade (anteriores a esta função): entram com `ultima_em = em`."""

    def listar_expirados(self, modo: str, limite: datetime, quantidade: int, tenant_id: str | None = None) -> list[str]:
        """Threads do modo com `ultima_em` anterior a `limite`."""

    def remover_se_expirado(self, thread_id: str, limite: datetime) -> bool:
        """Apaga a linha só se continuar expirada (uma mensagem nova a atualiza). `True` se apagou."""

    def exclusividade(self) -> AbstractContextManager[bool]:
        """`True` para quem pegou o direito de varrer (uma instância por vez); `False` se outra instância já varre."""
