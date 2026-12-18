"""Limpeza periódica da memória das conversas (decisão P8: contato 30 dias, sessão e teste 24 h)."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Callable

from ..domain.retencao import LOTE_LIMPEZA, PRAZO_POR_MODO
from .portas import ApagadorMemoria, RepositorioAtividade
from .travas import TravasPorConversa

LOGGER = logging.getLogger("motor")


@dataclass(frozen=True)
class ResultadoLimpeza:
    executou: bool = True
    registrados: int = 0
    apagados: int = 0
    falhas: int = 0


class LimpezaMemoria:
    """Apaga threads sem mensagem além do prazo do modo. Só contadores vão a log: o `thread_id` pode conter id de contato."""

    def __init__(
        self,
        *,
        atividade: RepositorioAtividade,
        memoria: ApagadorMemoria,
        travas: TravasPorConversa,
        agora: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
        tenant_id: str | None = None,
    ) -> None:
        self._atividade = atividade
        self._memoria = memoria
        self._travas = travas
        self._agora = agora
        # Só os testes restringem a uma empresa; em produção é `None` (todas).
        self._tenant_id = tenant_id

    def varrer(self) -> ResultadoLimpeza:
        with self._atividade.exclusividade() as obteve:
            if not obteve:
                return ResultadoLimpeza(executou=False)
            agora = self._agora()
            # Thread com memória gravada e sem registro de atividade (o registro falhou, por exemplo) começa a contar agora.
            registrados = self._atividade.registrar_orfaos(agora, self._tenant_id)
            apagados = falhas = 0
            for modo, prazo in PRAZO_POR_MODO.items():
                limite = agora - prazo
                while True:
                    lote = self._atividade.listar_expirados(modo, limite, LOTE_LIMPEZA, self._tenant_id)
                    if not lote:
                        break
                    progresso = 0
                    for thread_id in lote:
                        resultado = self._apagar(thread_id, limite)
                        apagados += resultado == 1
                        falhas += resultado == -1
                        progresso += resultado != -1
                    if progresso == 0:
                        break  # só falhas neste lote: tenta de novo na próxima varredura
        return ResultadoLimpeza(registrados=registrados, apagados=apagados, falhas=falhas)

    def _apagar(self, thread_id: str, limite: datetime) -> int:
        """1 apagou, 0 foi usado de novo no meio do caminho, -1 falhou."""
        # Mesma trava das execuções: uma mensagem do thread em andamento nunca perde a memória no meio do turno.
        with self._travas.obter(thread_id).trava:
            try:
                if not self._atividade.remover_se_expirado(thread_id, limite):
                    return 0
                self._memoria.delete_thread(thread_id)
                return 1
            except Exception as erro:
                LOGGER.warning("retencao_falha", extra={"campos": {"evento": "retencao_falha", "erro_tipo": type(erro).__name__}})
                return -1
