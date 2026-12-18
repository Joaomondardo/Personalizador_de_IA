"""Configuração do motor por variáveis de ambiente (spec 6.8).

Nenhum segredo tem valor padrão: sem a variável, o processo não sobe.
"""

from __future__ import annotations

import base64
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Mapping

from dotenv import load_dotenv

from ..domain.tipos import MOTOR_DEMONSTRACAO, MOTOR_PRODUCAO

MEMORIA_POSTGRES = "postgres"
MEMORIA_LOCAL = "memoria"
PORTA_PADRAO = 8100
# Mesmo mínimo do painel (`ambiente.ts`): um token curto demais é recusado na subida, nos dois lados.
TAMANHO_MINIMO_TOKEN = 32
VARIAVEIS_OBRIGATORIAS = (
    "MOTOR_TOKEN_SERVICO",
    "MOTOR_DATABASE_URL",
    "CHAVE_CREDENCIAIS",
    "GATEWAY_URL",
    "GATEWAY_TOKEN_SERVICO",
)
# motor/motor/infrastructure/configuracao.py -> raiz do repositório
ARQUIVO_ENV = Path(__file__).resolve().parents[3] / ".env"


class ErroConfiguracao(RuntimeError):
    """Variável de ambiente ausente ou inválida. A mensagem cita só o nome da variável."""


@dataclass(frozen=True)
class Configuracao:
    modo: str
    memoria: str
    porta: int
    # Segredos ficam fora do repr para não vazarem em log ou traceback.
    token_servico: str = field(repr=False)
    database_url: str = field(repr=False)
    chave_credenciais: bytes = field(repr=False)
    gateway_url: str = field(repr=False)
    gateway_token: str = field(repr=False)


def carregar_arquivo_env(caminho: Path = ARQUIVO_ENV) -> None:
    """Carrega o `.env` da raiz do repositório sem sobrescrever o que já está no ambiente."""
    if caminho.is_file():
        load_dotenv(caminho, override=False)


def ler_chave_credenciais(valor: str) -> bytes:
    try:
        chave = base64.b64decode(valor, validate=True)
    except Exception:
        raise ErroConfiguracao("CHAVE_CREDENCIAIS precisa estar em base64") from None
    if len(chave) != 32:
        raise ErroConfiguracao("CHAVE_CREDENCIAIS precisa ter 32 bytes (AES-256) em base64")
    return chave


def carregar_configuracao(ambiente: Mapping[str, str] | None = None) -> Configuracao:
    env = os.environ if ambiente is None else ambiente

    for nome in VARIAVEIS_OBRIGATORIAS:
        if not (env.get(nome) or "").strip():
            raise ErroConfiguracao(f"Variável de ambiente obrigatória ausente: {nome}. O motor não sobe sem ela.")

    for nome in ("MOTOR_TOKEN_SERVICO", "GATEWAY_TOKEN_SERVICO"):
        if len(env[nome].strip()) < TAMANHO_MINIMO_TOKEN:
            raise ErroConfiguracao(f"{nome} precisa ter no mínimo {TAMANHO_MINIMO_TOKEN} caracteres")

    modo = (env.get("MOTOR_MODO") or MOTOR_PRODUCAO).strip().lower()
    if modo not in (MOTOR_PRODUCAO, MOTOR_DEMONSTRACAO):
        raise ErroConfiguracao("MOTOR_MODO precisa ser 'producao' ou 'demonstracao'")

    # Padrão: Postgres em produção e memória local na demonstração; a variável, se definida, prevalece.
    padrao_memoria = MEMORIA_POSTGRES if modo == MOTOR_PRODUCAO else MEMORIA_LOCAL
    memoria = (env.get("MOTOR_MEMORIA") or padrao_memoria).strip().lower()
    if memoria not in (MEMORIA_POSTGRES, MEMORIA_LOCAL):
        raise ErroConfiguracao("MOTOR_MEMORIA precisa ser 'postgres' ou 'memoria'")
    if modo == MOTOR_PRODUCAO and memoria != MEMORIA_POSTGRES:
        # MemorySaver não é usado em produção: um reinício perderia o contexto das conversas (spec 6.4).
        raise ErroConfiguracao("MOTOR_MEMORIA=memoria só é aceito com MOTOR_MODO=demonstracao")

    try:
        porta = int((env.get("MOTOR_PORTA") or str(PORTA_PADRAO)).strip())
    except ValueError:
        raise ErroConfiguracao("MOTOR_PORTA precisa ser um número de porta") from None

    return Configuracao(
        modo=modo,
        memoria=memoria,
        porta=porta,
        token_servico=env["MOTOR_TOKEN_SERVICO"].strip(),
        database_url=env["MOTOR_DATABASE_URL"].strip(),
        chave_credenciais=ler_chave_credenciais(env["CHAVE_CREDENCIAIS"].strip()),
        gateway_url=env["GATEWAY_URL"].strip(),
        gateway_token=env["GATEWAY_TOKEN_SERVICO"].strip(),
    )
