"""Uma execução por conversa de cada vez neste processo."""

from __future__ import annotations

import threading
import weakref


class Trava:
    __slots__ = ("trava", "__weakref__")

    def __init__(self) -> None:
        self.trava = threading.Lock()


class TravasPorConversa:
    """Duas mensagens da mesma conversa não embaralham a memória; a limpeza de retenção usa a mesma trava do thread."""

    def __init__(self) -> None:
        self._guarda = threading.Lock()
        self._travas: "weakref.WeakValueDictionary[str, Trava]" = weakref.WeakValueDictionary()

    def obter(self, chave: str) -> Trava:
        with self._guarda:
            trava = self._travas.get(chave)
            if trava is None:
                trava = Trava()
                self._travas[chave] = trava
            return trava
