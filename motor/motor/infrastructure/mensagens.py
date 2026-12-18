"""Leitura de texto e de uso de tokens das mensagens do LangChain."""

from __future__ import annotations

from typing import Any


def texto_da_mensagem(mensagem: Any) -> str:
    """Texto de uma mensagem cujo conteúdo pode ser string ou lista de blocos."""
    conteudo = getattr(mensagem, "content", "")
    if isinstance(conteudo, str):
        return conteudo
    partes: list[str] = []
    for bloco in conteudo or []:
        if isinstance(bloco, str):
            partes.append(bloco)
        elif isinstance(bloco, dict) and bloco.get("type") in ("text", "output_text"):
            partes.append(str(bloco.get("text", "")))
    return "".join(partes)


def uso_da_mensagem(mensagem: Any) -> tuple[int, int]:
    """`(tokens_entrada, tokens_saida)` informados pelo provedor; zero quando não há uso."""
    uso = getattr(mensagem, "usage_metadata", None) or {}
    return int(uso.get("input_tokens") or 0), int(uso.get("output_tokens") or 0)


def tokens_cache_da_mensagem(mensagem: Any) -> int:
    """Tokens de ENTRADA que o provedor leu do cache de prefixo nesta chamada; zero quando o campo não existe.

    Fonte: langchain-core `UsageMetadata.input_token_details["cache_read"]` (preenchido pelo langchain-openai a partir de
    `prompt_tokens_details.cached_tokens`; nos níveis `priority`/`flex` o nome vem prefixado, ex.: `priority_cache_read`). É parte
    de `input_tokens`, não um acréscimo: serve só para medir o desconto, nunca para o teto.
    """
    uso = getattr(mensagem, "usage_metadata", None) or {}
    detalhes = uso.get("input_token_details") if isinstance(uso, dict) else None
    if not isinstance(detalhes, dict):
        return 0
    total = 0
    for chave, valor in detalhes.items():
        if isinstance(chave, str) and (chave == "cache_read" or chave.endswith("_cache_read")) and isinstance(valor, int) and not isinstance(valor, bool):
            total += max(0, valor)
    return total


def resposta_cortada_por_limite(mensagem: Any) -> bool:
    """A resposta parou por causa do limite de tokens? Aceita as duas APIs da OpenAI.

    - Chat Completions: `finish_reason == "length"`.
    - Responses API: `status == "incomplete"` com `incomplete_details.reason == "max_output_tokens"` (e `finish_reason` vem como o
      status, não como "length").
    O langchain-openai também grava `normalized_finish_reason == "length"` nas duas; ele vale como mais um sinal.
    """
    meta = getattr(mensagem, "response_metadata", None) or {}
    if meta.get("finish_reason") == "length" or meta.get("normalized_finish_reason") == "length":
        return True
    detalhes = meta.get("incomplete_details")
    motivo = detalhes.get("reason") if isinstance(detalhes, dict) else getattr(detalhes, "reason", None)
    return meta.get("status") == "incomplete" and motivo == "max_output_tokens"
