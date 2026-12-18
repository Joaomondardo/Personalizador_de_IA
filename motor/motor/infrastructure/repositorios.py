"""Repositórios psycopg do motor. Todo o SQL do motor fica neste módulo (contrato, seção 2).

O papel `motor_app` só tem SELECT nestas tabelas. As consultas de conhecimento sempre filtram por tenant.
"""

from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime
from typing import Any, Iterator, Sequence

from pgvector import Vector
from pgvector.psycopg import register_vector
from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from ..domain.tipos import MODO_PRODUCAO, MODO_TESTE, Provedor, Snapshot, TrechoBase

# A tabela depende do modo; o nome nunca vem da requisição.
SQL_SNAPSHOT = {
    MODO_PRODUCAO: (
        "SELECT id, tenant_id, agent_id, prompt_compilado, execucao FROM public.agent_versions WHERE id = %s"
    ),
    MODO_TESTE: (
        "SELECT id, tenant_id, agent_id, prompt_compilado, execucao FROM public.test_snapshots WHERE id = %s"
    ),
}

SQL_PROVEDOR = "SELECT id, tipo, ativo, credencial_cifrada, tenant_id FROM public.providers WHERE id = %s"

SQL_MODELOS_EMBEDDING = """
SELECT id, modelo_embedding FROM public.knowledge_revisions
WHERE id = ANY(%s::uuid[]) AND tenant_id = %s
"""

SQL_BUSCA_TRECHOS = """
SELECT c.texto, i.id AS item_id, i.tipo, i.titulo, i.origem, i.pergunta, r.numero AS revisao,
       1 - (c.embedding <=> %(vetor)s::vector) AS similaridade
FROM public.knowledge_chunks c
JOIN public.knowledge_items i ON i.id = c.item_id AND i.status = 'PRONTO' AND i.tenant_id = %(tenant)s
JOIN public.knowledge_revision_items ri ON ri.item_id = i.id
JOIN public.knowledge_revisions r ON r.id = ri.revisao_id
WHERE c.tenant_id = %(tenant)s AND r.tenant_id = %(tenant)s AND ri.revisao_id = ANY(%(revisoes)s::uuid[])
  AND c.embedding IS NOT NULL
ORDER BY c.embedding <=> %(vetor)s::vector
LIMIT 4
"""


def _configurar_conexao(conexao: Connection[Any]) -> None:
    register_vector(conexao)


def criar_pool_leitura(database_url: str, tamanho_maximo: int = 8) -> ConnectionPool:
    """Pool do papel `motor_app` para as leituras. Abre na hora, para falhar cedo se o banco estiver fora."""
    pool = ConnectionPool(
        conninfo=database_url,
        min_size=1,
        max_size=tamanho_maximo,
        kwargs={"autocommit": True, "row_factory": dict_row},
        configure=_configurar_conexao,
        open=False,
    )
    pool.open(wait=True, timeout=15)
    return pool


class RepositorioSnapshotPostgres:
    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def buscar(self, modo: str, snapshot_id: str) -> Snapshot | None:
        with self._pool.connection() as conexao:
            linha = conexao.execute(SQL_SNAPSHOT[modo], (snapshot_id,)).fetchone()
        if linha is None:
            return None
        return Snapshot(
            id=str(linha["id"]),
            tenant_id=str(linha["tenant_id"]),
            agente_id=str(linha["agent_id"]),
            prompt_compilado=linha["prompt_compilado"],
            execucao=linha["execucao"],
        )


class RepositorioProvedorPostgres:
    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def buscar(self, provedor_id: str) -> Provedor | None:
        with self._pool.connection() as conexao:
            linha = conexao.execute(SQL_PROVEDOR, (provedor_id,)).fetchone()
        if linha is None:
            return None
        return Provedor(
            id=str(linha["id"]),
            tipo=linha["tipo"],
            ativo=bool(linha["ativo"]),
            credencial_cifrada=linha["credencial_cifrada"],
            tenant_id=None if linha["tenant_id"] is None else str(linha["tenant_id"]),
        )


class RepositorioConhecimentoPostgres:
    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def modelos_embedding(self, tenant_id: str, revisoes: Sequence[str]) -> dict[str, list[str]]:
        with self._pool.connection() as conexao:
            linhas = conexao.execute(SQL_MODELOS_EMBEDDING, (list(revisoes), tenant_id)).fetchall()
        por_modelo: dict[str, list[str]] = {}
        for linha in linhas:
            por_modelo.setdefault(linha["modelo_embedding"], []).append(str(linha["id"]))
        return por_modelo

    def buscar_trechos(self, tenant_id: str, revisoes: Sequence[str], vetor: Sequence[float]) -> list[TrechoBase]:
        parametros = {"vetor": Vector(list(vetor)), "tenant": tenant_id, "revisoes": list(revisoes)}
        with self._pool.connection() as conexao:
            linhas = conexao.execute(SQL_BUSCA_TRECHOS, parametros).fetchall()
        return [
            TrechoBase(
                texto=linha["texto"],
                tipo=str(linha["tipo"]),
                titulo=linha["titulo"],
                origem=linha["origem"],
                pergunta=linha["pergunta"],
                revisao=int(linha["revisao"]),
                similaridade=float(linha["similaridade"]),
                item_id=None if linha["item_id"] is None else str(linha["item_id"]),
            )
            for linha in linhas
        ]


# ---------- atividade dos threads de memória (retenção) ----------

# O esquema `motor` pertence ao papel `motor_app` (migração 0002 do painel): a tabela nasce aqui, como as do checkpointer.
SQL_CRIAR_ATIVIDADE = (
    """
    CREATE TABLE IF NOT EXISTS motor.threads_atividade (
        thread_id text PRIMARY KEY,
        tenant_id text NOT NULL,
        modo text NOT NULL,
        ultima_em timestamptz NOT NULL
    )
    """,
    "CREATE INDEX IF NOT EXISTS threads_atividade_modo_ultima_em_idx ON motor.threads_atividade (modo, ultima_em)",
)

SQL_REGISTRAR_ATIVIDADE = """
INSERT INTO motor.threads_atividade (thread_id, tenant_id, modo, ultima_em) VALUES (%s, %s, %s, %s)
ON CONFLICT (thread_id) DO UPDATE
SET modo = EXCLUDED.modo, ultima_em = GREATEST(motor.threads_atividade.ultima_em, EXCLUDED.ultima_em)
"""

# Tenant e modo saem do formato do thread_id (`prod:{tenant}:{agente}:sessao|contato:...`, `teste:{tenant}:...`). Chave antiga de sessão
# (`prod:{tenant}:{agente}:{conversa}`, sem prefixo) cai em `sessao`. O quarto campo decide (um `%` do LIKE atravessaria os `:`).
SQL_REGISTRAR_ORFAOS = """
INSERT INTO motor.threads_atividade (thread_id, tenant_id, modo, ultima_em)
SELECT t.thread_id,
       split_part(t.thread_id, ':', 2),
       CASE WHEN t.thread_id LIKE 'teste:%%' THEN 'teste'
            WHEN t.thread_id LIKE 'prod:%%' AND split_part(t.thread_id, ':', 4) = 'contato' THEN 'contato'
            ELSE 'sessao' END,
       %(em)s
FROM (SELECT DISTINCT thread_id FROM motor.checkpoints) t
WHERE NOT EXISTS (SELECT 1 FROM motor.threads_atividade a WHERE a.thread_id = t.thread_id)
  AND (%(tenant)s::text IS NULL OR split_part(t.thread_id, ':', 2) = %(tenant)s)
ON CONFLICT (thread_id) DO NOTHING
"""

SQL_LISTAR_EXPIRADOS = """
SELECT thread_id FROM motor.threads_atividade
WHERE modo = %(modo)s AND ultima_em < %(limite)s AND (%(tenant)s::text IS NULL OR tenant_id = %(tenant)s)
ORDER BY ultima_em
LIMIT %(quantidade)s
"""

SQL_REMOVER_SE_EXPIRADO = "DELETE FROM motor.threads_atividade WHERE thread_id = %s AND ultima_em < %s RETURNING thread_id"
SQL_REMOVER_ATIVIDADE = "DELETE FROM motor.threads_atividade WHERE thread_id = %s"

# Chave do advisory lock que garante uma limpeza por vez entre instâncias do motor.
CHAVE_TRAVA_LIMPEZA = 7_240_001_003


class RepositorioAtividadePostgres:
    def __init__(self, pool: ConnectionPool) -> None:
        self._pool = pool

    def criar_tabela(self) -> None:
        with self._pool.connection() as conexao:
            for comando in SQL_CRIAR_ATIVIDADE:
                conexao.execute(comando)

    def registrar(self, thread_id: str, tenant_id: str, modo: str, em: datetime) -> None:
        with self._pool.connection() as conexao:
            conexao.execute(SQL_REGISTRAR_ATIVIDADE, (thread_id, tenant_id.lower(), modo, em))

    def remover(self, thread_id: str) -> None:
        with self._pool.connection() as conexao:
            conexao.execute(SQL_REMOVER_ATIVIDADE, (thread_id,))

    def registrar_orfaos(self, em: datetime, tenant_id: str | None = None) -> int:
        with self._pool.connection() as conexao:
            return conexao.execute(SQL_REGISTRAR_ORFAOS, {"em": em, "tenant": tenant_id}).rowcount

    def listar_expirados(self, modo: str, limite: datetime, quantidade: int, tenant_id: str | None = None) -> list[str]:
        parametros = {"modo": modo, "limite": limite, "quantidade": quantidade, "tenant": tenant_id}
        with self._pool.connection() as conexao:
            return [linha["thread_id"] for linha in conexao.execute(SQL_LISTAR_EXPIRADOS, parametros).fetchall()]

    def remover_se_expirado(self, thread_id: str, limite: datetime) -> bool:
        with self._pool.connection() as conexao:
            return conexao.execute(SQL_REMOVER_SE_EXPIRADO, (thread_id, limite)).fetchone() is not None

    @contextmanager
    def exclusividade(self) -> Iterator[bool]:
        """`pg_try_advisory_lock` numa conexão segurada durante toda a varredura (o pool está em autocommit)."""
        with self._pool.connection() as conexao:
            obteve = bool(conexao.execute("SELECT pg_try_advisory_lock(%s) AS ok", (CHAVE_TRAVA_LIMPEZA,)).fetchone()["ok"])
            try:
                yield obteve
            finally:
                if obteve:
                    conexao.execute("SELECT pg_advisory_unlock(%s)", (CHAVE_TRAVA_LIMPEZA,))
