"""Janela de memória enviada ao modelo (spec 6.4): só as 35 mensagens mais recentes.

O corte limita o que vai ao modelo; a memória salva no checkpointer não é apagada.
As funções usam só os atributos comuns das mensagens (`type`, `content`, `tool_calls`,
`tool_call_id`), sem depender de biblioteca de provedor.
"""

from __future__ import annotations

from typing import Any, Sequence

LIMITE_MENSAGENS = 35

_TIPO_IA = "ai"
_TIPO_FERRAMENTA = "tool"


def _tipo(mensagem: Any) -> str:
    return getattr(mensagem, "type", "")


def _ids_pedidos(mensagem: Any) -> list[str]:
    if _tipo(mensagem) != _TIPO_IA:
        return []
    return [str(p.get("id")) for p in (getattr(mensagem, "tool_calls", None) or [])]


def _sem_conteudo(mensagem: Any) -> bool:
    conteudo = getattr(mensagem, "content", "")
    return not conteudo or (isinstance(conteudo, str) and not conteudo.strip())


def remover_incompletas(mensagens: Sequence[Any]) -> list[Any]:
    """Tira da visão do modelo o que quebraria a chamada ao provedor.

    - pedido de ferramenta sem todos os resultados logo depois (execução anterior interrompida);
    - resultado de ferramenta sem o pedido correspondente;
    - resposta do agente vazia e sem pedido de ferramenta (atendimento transferido ou concluído).
    """
    limpas: list[Any] = []
    i = 0
    total = len(mensagens)
    while i < total:
        mensagem = mensagens[i]
        pedidos = _ids_pedidos(mensagem)
        if pedidos:
            j = i + 1
            while j < total and _tipo(mensagens[j]) == _TIPO_FERRAMENTA:
                j += 1
            resultados = mensagens[i + 1 : j]
            respondidos = {str(getattr(r, "tool_call_id", "")) for r in resultados}
            if set(pedidos) <= respondidos:
                limpas.append(mensagem)
                limpas.extend(r for r in resultados if str(getattr(r, "tool_call_id", "")) in set(pedidos))
            i = j
            continue
        if _tipo(mensagem) == _TIPO_FERRAMENTA:
            i += 1  # resultado órfão
            continue
        if _tipo(mensagem) == _TIPO_IA and _sem_conteudo(mensagem):
            i += 1
            continue
        limpas.append(mensagem)
        i += 1
    return limpas


def cortar_janela(mensagens: Sequence[Any], limite: int = LIMITE_MENSAGENS) -> list[Any]:
    """Devolve no máximo `limite` mensagens, as mais recentes, sem separar pedido e resultado.

    Se o corte cair no meio de um bloco (pedido de ferramenta + resultados), o bloco inteiro
    sai da janela, para ela nunca passar do limite. Só quando isso esvaziaria a janela o bloco
    é mantido inteiro.
    """
    limpas = remover_incompletas(mensagens)
    if len(limpas) <= limite:
        return limpas
    corte = len(limpas) - limite
    inicio = corte
    while inicio < len(limpas) and _tipo(limpas[inicio]) == _TIPO_FERRAMENTA:
        inicio += 1
    if inicio == len(limpas):
        inicio = corte
        while inicio > 0 and _tipo(limpas[inicio]) == _TIPO_FERRAMENTA:
            inicio -= 1
    return limpas[inicio:]
