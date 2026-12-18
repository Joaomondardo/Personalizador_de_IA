"""Modelos simulados usados só nos testes, para provocar limites e observar a memória."""

from __future__ import annotations

import time
import uuid
from typing import Any, Callable, Sequence

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult


class ModeloRoteiro(BaseChatModel):
    """Segue um roteiro: `decidir(mensagens, resultados_desta_execucao)` devolve texto, `(ferramenta, args)` ou uma lista delas."""

    decidir: Any
    registro: Any  # dict compartilhado: {"chamadas": int, "vistas": list}
    uso: Any = None  # (tokens_entrada, tokens_saida) ou (tokens_entrada, tokens_saida, lidos_do_cache) informados em cada chamada
    atraso_s: float = 0.0

    @property
    def _llm_type(self) -> str:
        return "roteiro-de-teste"

    def bind_tools(self, tools: Sequence[Any], **kwargs: Any) -> "ModeloRoteiro":
        return self

    def _generate(self, messages: list[BaseMessage], stop: Any = None, run_manager: Any = None, **kwargs: Any) -> ChatResult:
        self.registro["chamadas"] = self.registro.get("chamadas", 0) + 1
        self.registro.setdefault("vistas", []).append(list(messages))
        if self.atraso_s:
            time.sleep(self.atraso_s)
        ultima_humana = max(i for i, m in enumerate(messages) if isinstance(m, HumanMessage))
        resultados = [m for m in messages[ultima_humana + 1 :] if isinstance(m, ToolMessage)]
        decisao = self.decidir(messages, resultados)
        if isinstance(decisao, (tuple, list)):
            # Uma tupla pede uma ferramenta; uma lista de tuplas pede várias em paralelo.
            pedidos = [decisao] if isinstance(decisao, tuple) else decisao
            mensagem = AIMessage(
                content="",
                tool_calls=[
                    {"name": nome, "args": argumentos, "id": f"t_{uuid.uuid4().hex}", "type": "tool_call"}
                    for nome, argumentos in pedidos
                ],
            )
        else:
            mensagem = AIMessage(content=decisao)
        if self.uso:
            entrada, saida, *resto = self.uso
            mensagem.usage_metadata = {"input_tokens": entrada, "output_tokens": saida, "total_tokens": entrada + saida}
            if resto:
                mensagem.usage_metadata["input_token_details"] = {"cache_read": resto[0]}
        return ChatResult(generations=[ChatGeneration(message=mensagem)])


class FabricaFalsa:
    """Fábrica de modelos que entrega sempre o mesmo modelo de teste e conta quantas vezes foi usada."""

    def __init__(self, decidir: Callable[..., Any] | None = None, **opcoes: Any) -> None:
        self.registro: dict[str, Any] = {"chamadas": 0, "vistas": []}
        self.criacoes: list[dict[str, Any]] = []
        self._decidir = decidir or (lambda mensagens, resultados: "resposta de teste")
        self._opcoes = opcoes

    @property
    def chamadas(self) -> int:
        return self.registro["chamadas"]

    def criar_conversa(
        self, *, modelo: str, esforco: str | None, temperatura: float | None, chave: str | None, tempo_limite_s: float, **extras: Any
    ) -> Any:
        self.criacoes.append({"modelo": modelo, "esforco": esforco, "temperatura": temperatura, "chave": chave, **extras})
        return ModeloRoteiro(decidir=self._decidir, registro=self.registro, **self._opcoes)


def textos_humanos(mensagens: Sequence[BaseMessage]) -> list[str]:
    return [str(m.content) for m in mensagens if isinstance(m, HumanMessage)]


def ecoar_historico(mensagens: Sequence[BaseMessage], resultados: Sequence[BaseMessage]) -> str:
    """Responde listando tudo o que o contato já disse nesta conversa (o que o modelo enxerga da memória)."""
    return "HISTORICO: " + " | ".join(textos_humanos(mensagens))
