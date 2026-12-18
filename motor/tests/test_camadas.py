"""Regras de camadas de docs/architecture.md (seção 2) aplicadas ao pacote do motor."""

from __future__ import annotations

import ast
from pathlib import Path

PACOTE = Path(__file__).resolve().parents[1] / "motor"
BIBLIOTECAS_DE_INFRA = ("psycopg", "psycopg_pool", "pgvector", "fastapi", "uvicorn", "httpx", "langchain",
                        "langchain_openai", "langgraph", "cryptography", "dotenv")


def _importacoes(arquivo: Path) -> list[str]:
    """Nomes importados, com os relativos resolvidos para `motor.<camada>...`."""
    nomes: list[str] = []
    partes = arquivo.relative_to(PACOTE.parent).with_suffix("").parts
    for no in ast.walk(ast.parse(arquivo.read_text(encoding="utf-8"))):
        if isinstance(no, ast.Import):
            nomes += [a.name for a in no.names]
        elif isinstance(no, ast.ImportFrom):
            if no.level:
                base = list(partes[: len(partes) - no.level])
                nomes.append(".".join(base + ([no.module] if no.module else [])))
            elif no.module:
                nomes.append(no.module)
    return nomes


def _da_camada(camada: str) -> dict[str, list[str]]:
    return {str(a.relative_to(PACOTE)): _importacoes(a) for a in sorted((PACOTE / camada).glob("*.py"))}


def _usa(importacoes: list[str], prefixos: tuple[str, ...]) -> list[str]:
    return [i for i in importacoes if any(i == p or i.startswith(p + ".") for p in prefixos)]


def test_dominio_nao_importa_outras_camadas_nem_bibliotecas_de_infraestrutura() -> None:
    proibidos = ("motor.application", "motor.infrastructure", "motor.presentation", "langchain_core", *BIBLIOTECAS_DE_INFRA)
    for arquivo, importacoes in _da_camada("domain").items():
        assert _usa(importacoes, proibidos) == [], arquivo


def test_aplicacao_so_conhece_o_dominio_e_nao_acessa_banco_nem_bibliotecas_externas() -> None:
    proibidos = ("motor.infrastructure", "motor.presentation", "langchain_core", *BIBLIOTECAS_DE_INFRA)
    for arquivo, importacoes in _da_camada("application").items():
        assert _usa(importacoes, proibidos) == [], arquivo


def test_apresentacao_nao_acessa_infraestrutura_nem_banco() -> None:
    proibidos = ("motor.infrastructure", "psycopg", "psycopg_pool", "pgvector", "langchain", "langgraph", "langchain_openai")
    for arquivo, importacoes in _da_camada("presentation").items():
        assert _usa(importacoes, proibidos) == [], arquivo


def test_sql_e_psycopg_so_existem_na_infraestrutura_de_banco() -> None:
    # Consultas só em repositorios.py; memoria.py abre o pool do checkpointer, sem SQL próprio.
    for arquivo in sorted(PACOTE.rglob("*.py")):
        if arquivo.name != "repositorios.py":
            assert "SELECT " not in arquivo.read_text(encoding="utf-8"), arquivo.name
        if arquivo.name not in ("repositorios.py", "memoria.py"):
            assert _usa(_importacoes(arquivo), ("psycopg", "psycopg_pool", "pgvector")) == [], arquivo.name
