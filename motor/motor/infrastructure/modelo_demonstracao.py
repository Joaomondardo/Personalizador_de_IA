"""Modelo simulado do modo demonstração (spec 6.6): respostas roteirizadas, sem provedor e sem custo.

Roteiro por mensagem recebida:
1. `consultar_base` uma vez com a mensagem do contato (se a ferramenta estiver liberada);
2. com o resultado da ferramenta em mãos, responde com o trecho encontrado ou diz que não tem a
   informação. Nunca inventa conteúdo e nunca afirma uma ação sem `sucesso = true`.
"""

from __future__ import annotations

import json
import uuid
from typing import Any, Sequence

from langchain_core.callbacks import CallbackManagerForLLMRun
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from ..domain.dados_externos import remover_delimitadores
from ..domain.tipos import CONSULTAR_BASE

RESPOSTA_SEM_INFORMACAO = "Não tenho essa informação no momento."
RESPOSTA_BASE_INDISPONIVEL = "Não consegui consultar essa informação agora."


def _texto(mensagem: BaseMessage) -> str:
    conteudo = mensagem.content
    if isinstance(conteudo, str):
        return conteudo
    partes = [p if isinstance(p, str) else str(p.get("text", "")) for p in conteudo if isinstance(p, (str, dict))]
    return "".join(partes)


class ModeloDemonstracao(BaseChatModel):
    """Modelo de conversa simulado. `ferramentas` guarda os nomes liberados por `bind_tools`."""

    ferramentas: tuple[str, ...] = ()

    @property
    def _llm_type(self) -> str:
        return "demonstracao"

    def bind_tools(self, tools: Sequence[Any], **kwargs: Any) -> "ModeloDemonstracao":
        nomes: list[str] = []
        for ferramenta in tools:
            if isinstance(ferramenta, dict):
                nome = ferramenta.get("name") or (ferramenta.get("function") or {}).get("name")
            else:
                nome = getattr(ferramenta, "name", None)
            if nome:
                nomes.append(str(nome))
        return self.model_copy(update={"ferramentas": tuple(nomes)})

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        return ChatResult(generations=[ChatGeneration(message=self._responder(messages))])

    # ---------- roteiro ----------

    def _responder(self, mensagens: list[BaseMessage]) -> AIMessage:
        indice = max((i for i, m in enumerate(mensagens) if isinstance(m, HumanMessage)), default=-1)
        pergunta = _texto(mensagens[indice]) if indice >= 0 else ""
        resultados = [m for m in mensagens[indice + 1 :] if isinstance(m, ToolMessage)]
        if resultados:
            return AIMessage(content=self._responder_resultado(resultados[-1]))

        if CONSULTAR_BASE in self.ferramentas and pergunta.strip():
            return self._pedir(CONSULTAR_BASE, {"pergunta": pergunta})
        return AIMessage(content=RESPOSTA_SEM_INFORMACAO)

    @staticmethod
    def _pedir(nome: str, argumentos: dict[str, Any]) -> AIMessage:
        pedido = {"name": nome, "args": argumentos, "id": f"demo_{uuid.uuid4().hex}", "type": "tool_call"}
        return AIMessage(content="", tool_calls=[pedido])

    @staticmethod
    def _responder_resultado(resultado: ToolMessage) -> str:
        try:
            dados = json.loads(_texto(resultado))
        except ValueError:
            dados = None
        if not isinstance(dados, dict):
            dados = {}

        trechos = dados.get("trechos")
        if dados.get("encontrou") is True and isinstance(trechos, list) and trechos:
            texto = trechos[0].get("texto") if isinstance(trechos[0], dict) else None
            if isinstance(texto, str) and texto.strip():
                return remover_delimitadores(texto)
        if dados.get("encontrou") is False:
            return RESPOSTA_SEM_INFORMACAO
        return RESPOSTA_BASE_INDISPONIVEL


class FabricaModelosDemonstracao:
    """Fábrica do "provedor" de demonstração: não usa chave nem rede."""

    def criar_conversa(
        self, *, modelo: str, esforco: str | None, temperatura: float | None, chave: str | None, tempo_limite_s: float, **_ignorados: Any
    ) -> Any:
        # O modelo simulado ignora o limite de tokens (as respostas já são curtas).
        return ModeloDemonstracao()
