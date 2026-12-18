"""Geradores de embedding da consulta, um por modelo registrado nas revisões da base (contrato, seção 2).

Catálogo por nome de modelo (Strategy + Factory): acrescentar um modelo é registrar uma fábrica nova.
"""

from __future__ import annotations

from typing import Callable

from langchain_openai import OpenAIEmbeddings

from ..application.portas import GeradorEmbedding
from ..domain.embedding_demo import DIMENSOES, MODELO_DEMO, embedding_demo
from ..domain.erros import EmbeddingIndisponivel, FalhaEmbedding

MODELO_OPENAI = "text-embedding-3-small"
# O SQL do contrato sempre devolve os 4 trechos mais próximos, mesmo sem relação com a pergunta.
# No embedding de demonstração, similaridade abaixo deste piso significa quase nenhuma palavra em comum:
# o trecho é descartado para o modelo simulado não responder com conteúdo sem relação (não inventar).
SIMILARIDADE_MINIMA_DEMO = 0.2
# Com o embedding real não há corte: o modelo recebe os trechos do contrato e julga a relevância.
SIMILARIDADE_MINIMA_OPENAI = 0.0
TEMPO_LIMITE_EMBEDDING_S = 15.0
# Faixas de semelhança (consulta de teste da base): rótulo Alta/Média/Baixa pela escala de CADA modelo. Valores PROVISÓRIOS:
# calibrar com um modelo real (a escala do `text-embedding-3-small` não é a do embedding de demonstração).
FAIXA_ALTA_DEMO = 0.50
FAIXA_MEDIA_DEMO = 0.30
FAIXA_ALTA_OPENAI = 0.50
FAIXA_MEDIA_OPENAI = 0.30


class EmbeddingDemonstracao:
    similaridade_minima = SIMILARIDADE_MINIMA_DEMO
    faixa_alta = FAIXA_ALTA_DEMO
    faixa_media = FAIXA_MEDIA_DEMO

    def gerar(self, texto: str) -> list[float]:
        return embedding_demo(texto)


class EmbeddingOpenAI:
    similaridade_minima = SIMILARIDADE_MINIMA_OPENAI
    faixa_alta = FAIXA_ALTA_OPENAI
    faixa_media = FAIXA_MEDIA_OPENAI

    def __init__(self, chave: str) -> None:
        self._cliente = OpenAIEmbeddings(
            model=MODELO_OPENAI,
            api_key=chave,
            dimensions=DIMENSOES,
            timeout=TEMPO_LIMITE_EMBEDDING_S,
            max_retries=1,
        )

    def gerar(self, texto: str) -> list[float]:
        try:
            return self._cliente.embed_query(texto)
        except Exception:
            # Sem encadear: a exceção original pode trazer o texto da pergunta. Quem chama só precisa saber que o provedor falhou.
            raise FalhaEmbedding("embedding_falhou") from None


def _criar_demo(_chave: str | None) -> GeradorEmbedding:
    return EmbeddingDemonstracao()


def _criar_openai(chave: str | None) -> GeradorEmbedding:
    if not chave:
        raise EmbeddingIndisponivel("sem chave do provedor para o embedding")
    return EmbeddingOpenAI(chave)


class CatalogoEmbeddingsPadrao:
    def __init__(self) -> None:
        self._fabricas: dict[str, Callable[[str | None], GeradorEmbedding]] = {
            MODELO_DEMO: _criar_demo,
            MODELO_OPENAI: _criar_openai,
        }

    def obter(self, modelo_embedding: str, chave: str | None) -> GeradorEmbedding:
        fabrica = self._fabricas.get(modelo_embedding)
        if fabrica is None:
            raise EmbeddingIndisponivel("modelo de embedding desconhecido")
        return fabrica(chave)
