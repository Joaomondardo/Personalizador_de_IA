"""Modelos da OpenAI via `langchain-openai` (spec 5.3 e 6.9). A chave vem do provedor cadastrado, nunca do ambiente."""

from __future__ import annotations

from typing import Any

from langchain_openai import ChatOpenAI

from ..domain.formatacao import RESERVA_RACIOCINIO

TIPO_OPENAI = "openai"
# Uma nova tentativa do SDK, só para a chamada HTTP ao modelo (erro transitório);
# ferramentas e ações nunca são repetidas.
TENTATIVAS_EXTRAS = 1
# Cada chamada pode usar no máximo metade do prazo da execução: com uma nova tentativa, uma thread
# abandonada por tempo esgotado solta a trava da conversa em cerca de um prazo, não em minutos.
FRACAO_DO_PRAZO_POR_CHAMADA = 0.5
TEMPO_MINIMO_POR_CHAMADA_S = 5.0


def teto_de_saida(*, limite_tokens: int | None, maximo_tokens: int | None, esforco: str | None) -> int | None:
    """Teto de tokens enviado à API.

    Modelo comum: o limite do cliente. Modelo de raciocínio (com `esforco`): o teto da API CONTA os tokens de raciocínio
    (OpenAI, guia de raciocínio), então soma-se uma reserva por esforço para o limite do cliente continuar valendo para o
    texto visível; sem reserva o modelo gastaria tudo pensando e devolveria resposta vazia.
    """
    if maximo_tokens is not None:
        return maximo_tokens
    if limite_tokens is None:
        return None
    return limite_tokens + (RESERVA_RACIOCINIO.get(esforco, RESERVA_RACIOCINIO["high"]) if esforco else 0)


class FabricaModelosOpenAI:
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
        parametros: dict[str, Any] = {
            "model": modelo,
            "api_key": chave,
            "timeout": timeout_s if timeout_s is not None else max(TEMPO_MINIMO_POR_CHAMADA_S, tempo_limite_s * FRACAO_DO_PRAZO_POR_CHAMADA),
            "max_retries": TENTATIVAS_EXTRAS if tentativas_extras is None else tentativas_extras,
            # Responses API para TODO modelo OpenAI (um caminho só): o Chat Completions recusa ferramentas em modelo de raciocínio
            # (400 "Function tools with reasoning_effort are not supported"). `max_tokens` vira `max_output_tokens` e a temperatura
            # segue valendo para modelo comum (o langchain-openai a descarta para gpt-5 com raciocínio).
            "use_responses_api": True,
            # A Responses API guarda a resposta no servidor por padrão (`store=True`): conversa de cliente não fica armazenada.
            "store": False,
        }
        teto = teto_de_saida(limite_tokens=limite_tokens, maximo_tokens=maximo_tokens, esforco=esforco)
        if teto is not None:
            # `max_tokens` do ChatOpenAI vira `max_output_tokens` na Responses API (langchain-openai 1.8.8,
            # `_construct_responses_api_payload`); no Chat Completions seria `max_completion_tokens`. O teto conta raciocínio + texto.
            parametros["max_tokens"] = teto
        if esforco:
            parametros["reasoning_effort"] = esforco
            # Sem `store`, os itens de raciocínio entre as chamadas do laço de ferramentas só voltam se vierem criptografados.
            parametros["include"] = ["reasoning.encrypted_content"]
        elif temperatura is not None:
            # `temperature` do ChatOpenAI (langchain-openai). Só sem esforço de raciocínio: modelos de raciocínio (o1, gpt-5)
            # rejeitam temperatura diferente de 1 na API; o próprio ChatOpenAI descarta o valor para gpt-5 sem
            # `reasoning_effort="none"`. Por isso o painel grava `temperatura = null` para esses modelos e o motor,
            # por segurança, não a envia quando há esforço.
            parametros["temperature"] = temperatura
        return ChatOpenAI(**parametros)
