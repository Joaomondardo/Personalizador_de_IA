"""Embedding de demonstração `demo-hash-v1` (contrato/README.md, seção 4).

A mesma regra está em painel/api/src/conhecimento/embedding-demo.ts; os casos de
contrato/embedding-demo-casos.json garantem que as duas implementações concordam.
"""

from __future__ import annotations

import math
import re
import unicodedata

MODELO_DEMO = "demo-hash-v1"
DIMENSOES = 1536
FNV_OFFSET = 0x811C9DC5
FNV_PRIMO = 0x01000193

PALAVRAS_VAZIAS = frozenset(
    (
        "que para com uma por mais como mas foi ele das tem seu sua ser quando muito nos isso ela entre "
        "era depois sem mesmo aos ter seus quem nas esse eles esta estao voce tinha foram essa num nem "
        "suas meu minha numa pelos elas qual lhe deles essas esses pelas este dele sobre tambem pelo pela "
        "ate isto aquele aquela dos the and quais onde voces nosso nossa"
    ).split()
)

_MARCAS_COMBINANTES = re.compile("[̀-ͯ]")
_TOKEN = re.compile("[a-z0-9]+")


def tokenizar(texto: str) -> list[str]:
    limpo = _MARCAS_COMBINANTES.sub("", unicodedata.normalize("NFD", texto.lower()))
    return [t for t in _TOKEN.findall(limpo) if len(t) >= 3 and t not in PALAVRAS_VAZIAS]


def fnv1a32(token: str) -> int:
    h = FNV_OFFSET
    for byte in token.encode("utf-8"):
        h ^= byte
        h = (h * FNV_PRIMO) & 0xFFFFFFFF
    return h


def componentes(texto: str) -> list[tuple[int, int]]:
    """Componentes não normalizados, ordenados por índice: [(indice, valor), ...]."""
    mapa: dict[int, int] = {}
    for token in tokenizar(texto):
        h = fnv1a32(token)
        indice = h % DIMENSOES
        sinal = -1 if h >> 31 == 1 else 1
        mapa[indice] = mapa.get(indice, 0) + sinal
    return sorted((i, v) for i, v in mapa.items() if v != 0)


def embedding_demo(texto: str) -> list[float]:
    vetor = [0.0] * DIMENSOES
    soma = 0
    for indice, valor in componentes(texto):
        vetor[indice] = float(valor)
        soma += valor * valor
    if soma == 0:
        vetor[0] = 1.0
        return vetor
    norma = math.sqrt(soma)
    return [v / norma for v in vetor]
