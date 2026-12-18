"""Busca na base de conhecimento, sem estado: a regra única de "quais trechos o modelo vê".

Usada pela ferramenta `consultar_base` do agente e pela consulta de teste da base (`POST /v1/consultar-base`). Sempre filtrada por
tenant (o repositório recebe o `tenant_id` em toda consulta). Exceções do catálogo de embeddings e do repositório sobem sem mudança.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Sequence

from ..domain.resposta_base import faixa_de_similaridade
from ..domain.tipos import TrechoBase
from .portas import CatalogoEmbeddings, RepositorioConhecimento

LIMITE_TRECHOS = 4


@dataclass(frozen=True)
class TrechoEncontrado:
    trecho: TrechoBase
    # `alta`, `media` ou `baixa`, pela escala do modelo de embedding que o achou.
    faixa: str


@dataclass(frozen=True)
class ResultadoBusca:
    # Acima do corte do modelo, do mais ao menos semelhante, no máximo `LIMITE_TRECHOS`: o que o modelo de resposta vê.
    usados: list[TrechoEncontrado] = field(default_factory=list)
    # Abaixo do corte do modelo de embedding, do mais ao menos semelhante. (Acima do corte, mas além do limite de 4 entre modelos
    # diferentes, o trecho some em silêncio, como sempre foi.)
    descartados: list[TrechoEncontrado] = field(default_factory=list)
    # Modelos de embedding das revisões encontradas para o tenant.
    modelos_embedding: list[str] = field(default_factory=list)

    @property
    def revisao_encontrada(self) -> bool:
        """`False` quando nenhuma das revisões é do tenant (ou não existe): nada foi buscado."""
        return bool(self.modelos_embedding)


def buscar_na_base(
    conhecimento: RepositorioConhecimento,
    embeddings: CatalogoEmbeddings,
    chave: str | None,
    tenant_id: str,
    revisoes: Sequence[str],
    pergunta: str,
) -> ResultadoBusca:
    if not revisoes or not pergunta.strip():
        return ResultadoBusca()
    usaveis: list[TrechoEncontrado] = []
    descartados: list[TrechoEncontrado] = []
    modelos: list[str] = []
    # Revisões com modelos de embedding diferentes são consultadas separadamente.
    for modelo, revisoes_do_modelo in conhecimento.modelos_embedding(tenant_id, list(revisoes)).items():
        modelos.append(modelo)
        gerador = embeddings.obter(modelo, chave)
        vetor = gerador.gerar(pergunta)
        for trecho in conhecimento.buscar_trechos(tenant_id, revisoes_do_modelo, vetor):
            achado = TrechoEncontrado(trecho, faixa_de_similaridade(trecho.similaridade, gerador.faixa_alta, gerador.faixa_media))
            (usaveis if trecho.similaridade >= gerador.similaridade_minima else descartados).append(achado)
    usaveis.sort(key=lambda t: t.trecho.similaridade, reverse=True)
    descartados.sort(key=lambda t: t.trecho.similaridade, reverse=True)
    return ResultadoBusca(usados=usaveis[:LIMITE_TRECHOS], descartados=descartados, modelos_embedding=modelos)
