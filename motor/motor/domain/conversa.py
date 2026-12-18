"""Identificador da memória de cada conversa (contrato, seção 5)."""

from __future__ import annotations

from .tipos import MEMORIA_CONTATO, MEMORIA_SESSAO, MEMORIA_TESTE, MODO_PRODUCAO, MODO_TESTE


def _contato_utilizavel(contato_id: str | None) -> str | None:
    texto = (contato_id or "").strip()
    return texto or None


def modo_memoria_efetivo(modo: str, memoria_do_agente: str, contato_id: str | None) -> str:
    """`teste`, `sessao` ou `contato`: o que de fato vale nesta execução.

    O chat de teste é sempre por sessão de teste. Agente por contato sem id de contato na entrada cai para a sessão.
    """
    if modo == MODO_TESTE:
        return MEMORIA_TESTE
    if memoria_do_agente == MEMORIA_CONTATO and _contato_utilizavel(contato_id):
        return MEMORIA_CONTATO
    return MEMORIA_SESSAO


def identificador_conversa(
    modo: str,
    tenant_id: str,
    agente_id: str,
    conversa_id: str,
    *,
    memoria: str = MEMORIA_SESSAO,
    contato_id: str | None = None,
) -> str:
    """Devolve o `thread_id` do checkpointer.

    Produção, por sessão: `prod:{tenant_id}:{agente_id}:sessao:{conversa_id}`. Produção, por contato:
    `prod:{tenant_id}:{agente_id}:contato:{contato_id}`. Teste: `teste:{tenant_id}:{conversa_id}`.
    Os prefixos diferentes garantem que o teste nunca enxerga memória de produção e que um `conversa_id` que comece com
    `contato:` não colide com a memória por contato. Chaves antigas (`prod:{t}:{a}:{conversa_id}`, sem prefixo) não são migradas:
    a retenção as trata como sessão e elas expiram em 24 h.
    """
    tenant = tenant_id.lower()
    if modo == MODO_PRODUCAO:
        if modo_memoria_efetivo(modo, memoria, contato_id) == MEMORIA_CONTATO:
            return f"prod:{tenant}:{agente_id.lower()}:contato:{_contato_utilizavel(contato_id)}"
        return f"prod:{tenant}:{agente_id.lower()}:sessao:{conversa_id}"
    if modo == MODO_TESTE:
        return f"teste:{tenant}:{conversa_id}"
    raise ValueError(f"modo de execução desconhecido: {modo}")
