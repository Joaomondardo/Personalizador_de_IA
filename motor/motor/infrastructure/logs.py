"""Log estruturado do motor: uma linha JSON por execução (spec 6.8 e 7.4).

Só entram os campos montados pelo caso de uso (ids, contadores, status). Texto de mensagens,
prompt, chaves, dados do contato e cabeçalhos nunca são registrados.
"""

from __future__ import annotations

import json
import logging
import sys
from datetime import datetime, timezone
from typing import Any

NOME_LOGGER = "motor"


class FormatadorJson(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        campos = getattr(record, "campos", None)
        base: dict[str, Any] = {
            "quando": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(timespec="milliseconds"),
            "nivel": record.levelname,
        }
        if isinstance(campos, dict):
            base.update(campos)
        else:
            base["evento"] = record.getMessage()
        return json.dumps(base, ensure_ascii=False, default=str)


def configurar_logs() -> logging.Logger:
    logger = logging.getLogger(NOME_LOGGER)
    if not any(getattr(h, "_do_motor", False) for h in logger.handlers):
        saida = logging.StreamHandler(sys.stdout)
        saida.setFormatter(FormatadorJson())
        saida._do_motor = True  # type: ignore[attr-defined]
        logger.addHandler(saida)
    logger.setLevel(logging.INFO)
    logger.propagate = True
    return logger


class RegistroExecucoesJson:
    def __init__(self, logger: logging.Logger | None = None) -> None:
        self._logger = logger or logging.getLogger(NOME_LOGGER)

    def registrar(self, campos: dict[str, Any]) -> None:
        nivel = logging.INFO if campos.get("status") == "ok" else logging.WARNING
        self._logger.log(nivel, campos.get("evento", "execucao"), extra={"campos": campos})
