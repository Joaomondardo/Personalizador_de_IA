"""SEC-5: trava dos testes com banco real. Aborta se uma URL não apontar para o banco local de desenvolvimento.

Nunca devolve nem imprime URL, usuário ou senha: só o NOME da variável.
"""

from __future__ import annotations

from collections.abc import Mapping
from urllib.parse import urlsplit

VARIAVEIS_DE_BANCO = ("DATABASE_URL", "DATABASE_URL_DONO", "MOTOR_DATABASE_URL")
HOSTS_LOCAIS = {"localhost", "127.0.0.1", "::1"}
PORTA_PADRAO_DESENVOLVIMENTO = "5452"


def problemas_da_trava(fonte: Mapping[str, str | None]) -> list[str]:
    definidas = [n for n in VARIAVEIS_DE_BANCO if (fonte.get(n) or "").strip()]
    if not definidas:
        return []
    problemas: list[str] = []
    if fonte.get("NODE_ENV") == "production":
        problemas.append("NODE_ENV=production: testes com banco não rodam em produção.")
    liberadas = {p.strip() for p in (fonte.get("TESTE_BANCO_PORTAS_PERMITIDAS") or "").split(",") if p.strip().isdigit()}
    liberadas.add(PORTA_PADRAO_DESENVOLVIMENTO)
    for nome in definidas:
        try:
            partes = urlsplit((fonte[nome] or "").strip())
            host = (partes.hostname or "").lower()
            porta = str(partes.port or 5432)
            esquema_ok = partes.scheme.startswith("postgres")
        except ValueError:
            problemas.append(f"{nome}: não é uma URL postgres válida.")
            continue
        if not esquema_ok or not host:
            problemas.append(f"{nome}: não é uma URL postgres válida.")
        elif host not in HOSTS_LOCAIS:
            problemas.append(f"{nome}: o host não é local (localhost, 127.0.0.1 ou ::1).")
        elif porta not in liberadas:
            problemas.append(
                f"{nome}: a porta {porta} não é a do banco de desenvolvimento ({PORTA_PADRAO_DESENVOLVIMENTO});"
                " libere em TESTE_BANCO_PORTAS_PERMITIDAS se for de propósito."
            )
    return problemas


def exigir_banco_de_teste_local(fonte: Mapping[str, str | None]) -> None:
    problemas = problemas_da_trava(fonte)
    if problemas:
        detalhe = "\n".join(f"  - {p}" for p in problemas)
        raise RuntimeError(f"TRAVA DE TESTE: execução abortada, o banco não é o de desenvolvimento local.\n{detalhe}")
