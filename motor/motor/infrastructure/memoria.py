"""Checkpointer do LangGraph que guarda a memória das conversas (spec 6.4; contrato, seção 5)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.postgres import PostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .configuracao import MEMORIA_POSTGRES


@dataclass
class Memoria:
    checkpointer: Any
    fechar: Callable[[], None]
    # Pool do checkpointer (só com Postgres): a tabela de atividade da retenção usa o mesmo.
    pool: Any = None


def criar_memoria(tipo: str, database_url: str, tamanho_maximo: int = 8) -> Memoria:
    """`postgres`: `PostgresSaver` no esquema `motor`. `memoria`: `InMemorySaver`, perde tudo ao reiniciar."""
    if tipo != MEMORIA_POSTGRES:
        return Memoria(checkpointer=InMemorySaver(), fechar=lambda: None)

    # Mesmos parâmetros de conexão de `PostgresSaver.from_conn_string`; o `setup()` exige autocommit.
    pool = ConnectionPool(
        conninfo=database_url,
        min_size=1,
        max_size=tamanho_maximo,
        kwargs={"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row},
        open=False,
    )
    pool.open(wait=True, timeout=15)
    checkpointer = PostgresSaver(pool)
    # As tabelas nascem no esquema `motor`, primeiro do search_path do papel motor_app.
    checkpointer.setup()
    return Memoria(checkpointer=checkpointer, fechar=pool.close, pool=pool)
