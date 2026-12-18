"""Delimitadores de dado externo (SEC-09).

Trechos da base e dados do contato voltam ao modelo como resultado de ferramenta. São texto escrito por
terceiros (documentos, páginas, nome de contato): o prompt manda tratá-los como dado, nunca como ordem, e aqui
eles viajam entre marcadores. O marcador é neutralizado dentro do conteúdo, para um texto forjado não "fechar"
o bloco e escapar. Isso REDUZ o risco de injeção indireta; não o elimina (o modelo ainda pode obedecer).
O mesmo par de marcadores está citado em `contrato/README.md` e nas regras protegidas do prompt.
"""

from __future__ import annotations

ABRE_DADO_EXTERNO = "<<<DADO_EXTERNO"
FECHA_DADO_EXTERNO = "DADO_EXTERNO>>>"


def neutralizar(texto: str) -> str:
    """Troca `<<<` e `>>>` por equivalentes visuais inofensivos, para que o conteúdo não forje marcador."""
    return texto.replace("<<<", "‹‹‹").replace(">>>", "›››")


def delimitar(texto: str) -> str:
    return f"{ABRE_DADO_EXTERNO}\n{neutralizar(texto)}\n{FECHA_DADO_EXTERNO}"


def remover_delimitadores(texto: str) -> str:
    """Só para o modelo simulado, que devolve o trecho como resposta: tira o envelope, não o conteúdo."""
    limpo = texto.strip()
    if limpo.startswith(ABRE_DADO_EXTERNO) and limpo.endswith(FECHA_DADO_EXTERNO):
        limpo = limpo[len(ABRE_DADO_EXTERNO) : -len(FECHA_DADO_EXTERNO)]
    return limpo.strip()
