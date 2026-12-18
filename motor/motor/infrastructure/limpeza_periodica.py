"""Agenda a limpeza de retenção: uma varredura por intervalo, em thread própria."""

from __future__ import annotations

import logging
import threading
from typing import Callable

from ..application.retencao import ResultadoLimpeza
from ..domain.retencao import INTERVALO_LIMPEZA_S

LOGGER = logging.getLogger("motor")


class LimpezaPeriodica:
    def __init__(self, varrer: Callable[[], ResultadoLimpeza], intervalo_s: float = INTERVALO_LIMPEZA_S) -> None:
        self._varrer = varrer
        self._intervalo_s = intervalo_s
        self._parar = threading.Event()
        self._thread = threading.Thread(target=self._laco, name="limpeza-memoria", daemon=True)

    def iniciar(self) -> None:
        self._thread.start()

    def parar(self) -> None:
        self._parar.set()
        if self._thread.is_alive():
            self._thread.join(timeout=5)

    def _laco(self) -> None:
        # A primeira varredura acontece na subida: registra os threads sem atividade anotada e apaga o que já venceu.
        while True:
            self._uma_vez()
            if self._parar.wait(self._intervalo_s):
                return

    def _uma_vez(self) -> None:
        try:
            r = self._varrer()
            if r.executou:
                # Só contadores: o thread_id pode conter o id do contato.
                LOGGER.info(
                    "retencao",
                    extra={"campos": {"evento": "retencao", "registrados": r.registrados, "apagados": r.apagados, "falhas": r.falhas}},
                )
        except Exception as erro:
            LOGGER.warning("retencao_falha", extra={"campos": {"evento": "retencao_falha", "erro_tipo": type(erro).__name__}})
