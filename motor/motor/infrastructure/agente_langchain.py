"""Loop modelo → ferramenta → modelo com `create_agent` do LangChain 1.x (spec 6.3).

O agente é montado a cada chamada com o modelo, o prompt compilado e as ferramentas do snapshot.
"""

from __future__ import annotations

from typing import Any, Callable, Sequence

from langchain.agents import create_agent
from langchain.agents.middleware import AgentMiddleware, ModelCallLimitMiddleware
from langchain.agents.middleware.model_call_limit import ModelCallLimitExceededError
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import StructuredTool
from langgraph.errors import GraphRecursionError
from pydantic import Field, create_model

from ..application.portas import DefinicaoFerramenta, ParametroFerramenta
from ..domain.erros import ErroExecucao, ErroProvedor, LimiteIteracoesAtingido, TetoTokensAtingido
from ..domain.formatacao import RESERVA_RACIOCINIO, cortar_em_fim_de_frase
from ..domain.janela import cortar_janela
from ..domain.limites import LIMITE_RECURSAO, MAX_CHAMADAS_MODELO, ControleLimites
from .mensagens import resposta_cortada_por_limite, texto_da_mensagem, tokens_cache_da_mensagem, uso_da_mensagem

RESULTADO_ERRO_FERRAMENTA = (
    '{"sucesso": false, "erro": "A ferramenta não pôde ser executada com esses parâmetros.", '
    '"aviso": "Não afirme sucesso nem invente o resultado."}'
)
# Fecho: última chamada, sem ferramentas, só para escrever a resposta ao contato depois que o teto de tokens estourou no meio do caminho.
LIMITE_TOKENS_FECHO = 600
AVISO_FECHO = (
    "\n\n[Aviso interno] O limite de consumo desta resposta foi atingido. Você não tem mais ferramentas nesta vez. "
    "Escreva agora, em poucas frases, a resposta final ao contato com o que JÁ foi feito nesta conversa, sem afirmar nada que não tenha sido confirmado."
)

# Anotação na mensagem salva (memória por contato). O adaptador do provedor não a envia: do contato só vão o papel e o texto.
CHAVE_ATENDIMENTO = "atendimento"


def _chamadas_de_ferramenta(resposta: Any) -> bool:
    return any(isinstance(m, AIMessage) and getattr(m, "tool_calls", None) for m in _mensagens_da_resposta(resposta))


def _mensagens_da_resposta(resposta: Any) -> list[Any]:
    return list(getattr(resposta, "result", None) or [resposta])


class ControleExecucaoMiddleware(AgentMiddleware):
    """Aplica, em cada chamada, a janela de memória e os limites de tempo e de tokens da execução."""

    def __init__(self, controle: ControleLimites) -> None:
        super().__init__()
        self._controle = controle

    def wrap_model_call(self, request: Any, handler: Callable[[Any], Any]) -> Any:
        self._controle.iniciar_chamada_modelo()
        # O corte vale só para o que vai ao modelo; a memória salva continua inteira.
        pedido = request.override(messages=cortar_janela(request.messages))
        try:
            resposta = handler(pedido)
        except ErroExecucao:
            raise
        except Exception as erro:
            # Depois do prazo a causa é o tempo; antes dele, qualquer falha da chamada é do provedor.
            # Só o nome da classe vai para o log; a exceção original não é encadeada porque a
            # mensagem dela pode trazer conteúdo da conversa.
            self._controle.verificar_prazo()
            raise ErroProvedor(f"falha_na_chamada_ao_modelo:{type(erro).__name__}") from None

        estourou = False
        for mensagem in _mensagens_da_resposta(resposta):
            if isinstance(mensagem, AIMessage):
                estourou = self._controle.somar_uso(*uso_da_mensagem(mensagem), tokens_cache_da_mensagem(mensagem)) or estourou
        self._controle.verificar_prazo()
        if not estourou:
            return resposta
        # O teto estourou NESTA chamada. Resposta final já pronta: vale (os tokens já foram gastos).
        if not _chamadas_de_ferramenta(resposta):
            self._controle.teto_ultrapassado = True
            return resposta
        # O modelo ainda quer continuar. Sem ação com efeito feita, é falha; com ação feita, o contato não pode ficar sem resposta.
        if not (self._controle.houve_acao_com_efeito() and self._controle.pode_chamar_modelo()):
            raise TetoTokensAtingido("teto_tokens")
        return self._fechar(request, handler)

    def _fechar(self, request: Any, handler: Callable[[Any], Any]) -> Any:
        """Descarta as ferramentas pendentes e faz UMA chamada sem ferramentas, com saída curta, para escrever a resposta ao contato."""
        self._controle.iniciar_chamada_modelo()
        limite = LIMITE_TOKENS_FECHO + RESERVA_RACIOCINIO.get(getattr(request.model, "reasoning_effort", None) or "", 0)
        base = texto_da_mensagem(request.system_message) if request.system_message is not None else ""
        pedido = request.override(
            messages=cortar_janela(request.messages),
            tools=[],
            tool_choice=None,
            system_message=SystemMessage(content=base + AVISO_FECHO),
            model_settings={**request.model_settings, "max_tokens": limite},
        )
        try:
            resposta = handler(pedido)
        except ErroExecucao:
            raise
        except Exception:
            self._controle.verificar_prazo()
            raise ErroProvedor("falha_no_fecho") from None
        for mensagem in _mensagens_da_resposta(resposta):
            if isinstance(mensagem, AIMessage):
                self._controle.somar_uso(*uso_da_mensagem(mensagem), tokens_cache_da_mensagem(mensagem))
        self._controle.verificar_prazo()
        # Sem ferramentas para chamar, um pedido de ferramenta ou um texto vazio não é resposta: segue a falha do teto.
        if _chamadas_de_ferramenta(resposta) or not any(
            isinstance(m, AIMessage) and texto_da_mensagem(m).strip() for m in _mensagens_da_resposta(resposta)
        ):
            raise TetoTokensAtingido("teto_tokens")
        self._controle.teto_ultrapassado = True
        return resposta

    def wrap_tool_call(self, request: Any, handler: Callable[[Any], Any]) -> Any:
        self._controle.verificar_prazo()
        try:
            return handler(request)
        except ErroExecucao:
            raise
        except Exception:
            # Erro de ferramenta (inclusive parâmetros inválidos) volta ao modelo como resultado.
            chamada = request.tool_call
            return ToolMessage(
                content=RESULTADO_ERRO_FERRAMENTA,
                tool_call_id=chamada["id"],
                name=chamada.get("name"),
                status="error",
            )


def converter_ferramenta(definicao: DefinicaoFerramenta) -> StructuredTool:
    def campo(p: ParametroFerramenta) -> tuple[type, Any]:
        # `opcoes` vira `enum` só no esquema mostrado ao modelo: o tipo continua texto, e valor fora da lista chega à ferramenta, que
        # devolve a recusa clara (e não o erro genérico de parâmetro inválido).
        extra = {"json_schema_extra": {"enum": list(p.opcoes)}} if p.opcoes else {}
        if p.obrigatorio:
            return (str, Field(description=p.descricao, **extra))
        return (str, Field(default="", description=p.descricao, **extra))

    campos: dict[str, Any] = {p.nome: campo(p) for p in definicao.parametros}
    esquema = create_model(f"Parametros_{definicao.nome}", **campos)
    return StructuredTool.from_function(
        func=definicao.executar,
        name=definicao.nome,
        description=definicao.descricao,
        args_schema=esquema,
    )


def atendimento_novo(salvas: Sequence[Any], atendimento: str) -> bool:
    """A memória é de outro atendimento e o contato ainda não recebeu resposta neste?

    Mensagem que falhou fica na memória sem resposta: a seguinte ainda conta como a primeira. Mensagem guardada antes de o atendimento ser
    anotado (memória antiga) não diz de quem é: na dúvida, não é atendimento novo.
    """
    respondida = False
    for mensagem in reversed(salvas):
        if isinstance(mensagem, AIMessage):
            respondida = respondida or bool(not mensagem.tool_calls and texto_da_mensagem(mensagem).strip())
        elif isinstance(mensagem, HumanMessage):
            de_quem = mensagem.additional_kwargs.get(CHAVE_ATENDIMENTO)
            if de_quem != atendimento:
                return de_quem is not None
            if respondida:
                return False
    return False


class ExecutorAgenteLangChain:
    def __init__(self, checkpointer: Any) -> None:
        self._checkpointer = checkpointer

    def _mensagens_salvas(self, configuracao: Any) -> Sequence[Any]:
        salvo = self._checkpointer.get_tuple(configuracao)
        return salvo.checkpoint.get("channel_values", {}).get("messages") or [] if salvo else []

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
        configuracao = {
            "configurable": {"thread_id": identificador_conversa},
            "recursion_limit": LIMITE_RECURSAO,
        }
        if atendimento and prompt_atendimento_novo and atendimento_novo(self._mensagens_salvas(configuracao), atendimento):
            prompt = prompt_atendimento_novo
        agente = create_agent(
            modelo,
            tools=[converter_ferramenta(f) for f in ferramentas],
            system_prompt=prompt,
            middleware=[
                # Limite por execução (por mensagem recebida); com "error" a execução para antes da 11ª chamada.
                ModelCallLimitMiddleware(run_limit=MAX_CHAMADAS_MODELO, exit_behavior="error"),
                ControleExecucaoMiddleware(controle),
            ],
            checkpointer=self._checkpointer,
        )
        entrada = HumanMessage(content=mensagem, additional_kwargs={CHAVE_ATENDIMENTO: atendimento} if atendimento else {})
        try:
            estado = agente.invoke({"messages": [entrada]}, config=configuracao)
        except ErroExecucao:
            raise
        except ModelCallLimitExceededError:
            raise LimiteIteracoesAtingido("limite_chamadas_modelo") from None
        except GraphRecursionError:
            raise LimiteIteracoesAtingido("limite_recursao") from None

        mensagens = estado.get("messages") or []
        ultima = mensagens[-1] if mensagens else None
        if not isinstance(ultima, AIMessage):
            return ""
        texto = texto_da_mensagem(ultima)
        if resposta_cortada_por_limite(ultima):
            # O limite de tokens da resposta cortou o texto: fica só o que termina em fim de frase. Sem nenhum, é falha.
            texto = cortar_em_fim_de_frase(texto)
            if not texto:
                raise ErroProvedor("resposta_cortada_vazia")
        return texto
