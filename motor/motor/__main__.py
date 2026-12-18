"""Sobe o motor: `uv run python -m motor`. Escuta só em 127.0.0.1 (rede interna)."""

from __future__ import annotations

import sys

import uvicorn

from .composicao import montar_motor
from .domain.tipos import MOTOR_PRODUCAO
from .infrastructure.configuracao import ErroConfiguracao, carregar_arquivo_env, carregar_configuracao
from .infrastructure.logs import configurar_logs

ENDERECO = "127.0.0.1"


def main() -> int:
    carregar_arquivo_env()
    try:
        config = carregar_configuracao()
    except ErroConfiguracao as erro:
        print(f"Motor não iniciado: {erro}", file=sys.stderr)
        return 2

    logger = configurar_logs()
    # A limpeza de retenção da memória só roda em produção (e a produção sempre usa o Postgres).
    motor = montar_motor(config, iniciar_limpeza=config.modo == MOTOR_PRODUCAO)
    logger.info("inicio", extra={"campos": {"evento": "inicio", "modo_motor": config.modo,
                                            "memoria": config.memoria, "porta": config.porta}})
    try:
        # O log de acesso do uvicorn fica desligado: o motor registra uma linha própria por execução,
        # sem corpo, cabeçalhos ou segredos.
        uvicorn.run(motor.api, host=ENDERECO, port=config.porta, access_log=False, log_level="warning")
    finally:
        motor.fechar()
    return 0


if __name__ == "__main__":
    sys.exit(main())
