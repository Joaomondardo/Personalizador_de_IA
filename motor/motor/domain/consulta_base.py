"""Tipos da consulta de teste da base (`POST /v1/consultar-base`, contrato 1.1). Sem rede nem banco."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class EntradaConsultaBase:
    tenant_id: str
    revisao_id: str
    # Texto digitado pelo gestor: nunca vai a log.
    pergunta: str = field(repr=False)
    provedor_id: str | None
    provedor_tipo: str
    modelo: str
    esforco: str | None
    temperatura: float | None
    limite_tokens_resposta: int
    tempo_limite_s: float


@dataclass(frozen=True)
class TrechoConsultado:
    item_id: str | None
    tipo: str
    nome: str
    texto: str = field(repr=False)
    similaridade: float
    faixa: str
    usado: bool


@dataclass(frozen=True)
class ConsumoConsulta:
    modelo: str
    tokens_entrada: int
    tokens_saida: int
    chamadas_modelo: int
    duracao_ms: int


@dataclass(frozen=True)
class SaidaConsultaBase:
    status: str
    encontrou: bool
    resposta: str = field(repr=False)
    trechos: list[TrechoConsultado]
    modelo_embedding: str | None
    consumo: ConsumoConsulta
    codigo_falha: str | None
    demonstracao: bool
