"""Limites por mensagem recebida (spec 6.3): chamadas ao modelo, teto de tokens e tempo total."""

from __future__ import annotations

import threading
import time
from typing import Callable

from .erros import LimiteIteracoesAtingido, TempoEsgotado, TetoTokensAtingido

MAX_CHAMADAS_MODELO = 10
# Trava extra do grafo. Cada volta do loop usa poucos passos (limite, modelo, contagem, ferramentas);
# o valor cobre as 10 chamadas com folga e ainda interrompe um loop que escape do contador.
LIMITE_RECURSAO = 80


class ControleLimites:
    """Contadores e prazo de UMA execução. Seguro para uso entre a thread da requisição e a de trabalho."""

    def __init__(
        self,
        *,
        teto_tokens: int | None,
        tempo_limite_s: float,
        max_chamadas: int = MAX_CHAMADAS_MODELO,
        relogio: Callable[[], float] = time.monotonic,
    ) -> None:
        self._teto_tokens = teto_tokens
        self._max_chamadas = max_chamadas
        self._relogio = relogio
        self._prazo = relogio() + tempo_limite_s
        self._trava = threading.Lock()
        self._cancelada = threading.Event()
        self.chamadas_modelo = 0
        self.tokens_entrada = 0
        self.tokens_saida = 0
        # Parte de `tokens_entrada` que o provedor leu do cache de prefixo (só medição: o teto continua contando o total).
        self.tokens_entrada_cache = 0
        # Responde se já houve ação com efeito bem-sucedida (transferir, concluir, atualizar contato, card); o caso de uso liga ao estado das ferramentas.
        self.houve_acao_com_efeito: Callable[[], bool] = lambda: False
        # A resposta entregue passou do teto de tokens (a chamada que estourou já trazia a resposta, ou foi o fecho).
        self.teto_ultrapassado = False

    @property
    def total_tokens(self) -> int:
        return self.tokens_entrada + self.tokens_saida

    def restante_s(self) -> float:
        return self._prazo - self._relogio()

    def cancelar(self) -> None:
        """Marca a execução como abandonada: nenhuma nova chamada ao modelo ou ferramenta começa."""
        self._cancelada.set()

    def verificar_prazo(self) -> None:
        if self._cancelada.is_set() or self.restante_s() <= 0:
            raise TempoEsgotado("tempo_limite")

    def pode_chamar_modelo(self) -> bool:
        return self.chamadas_modelo < self._max_chamadas

    def iniciar_chamada_modelo(self) -> None:
        """Chamado imediatamente antes de cada chamada ao modelo."""
        self.verificar_prazo()
        with self._trava:
            if self.chamadas_modelo >= self._max_chamadas:
                raise LimiteIteracoesAtingido("limite_chamadas_modelo")
            self.chamadas_modelo += 1

    def somar_uso(self, tokens_entrada: int, tokens_saida: int, tokens_entrada_cache: int = 0) -> bool:
        """Soma o uso de uma chamada e diz se o total passou do teto de tokens (sem levantar): quem chama decide o que fazer.

        `tokens_entrada_cache` já está dentro de `tokens_entrada`; é guardado à parte e NÃO é descontado do teto.
        """
        with self._trava:
            self.tokens_entrada += max(0, int(tokens_entrada))
            self.tokens_saida += max(0, int(tokens_saida))
            self.tokens_entrada_cache += max(0, int(tokens_entrada_cache))
            return self._teto_tokens is not None and self.total_tokens > self._teto_tokens

    def registrar_uso(self, tokens_entrada: int, tokens_saida: int) -> None:
        """Soma o uso de uma chamada e aplica o teto de tokens da execução, quando ativo."""
        if self.somar_uso(tokens_entrada, tokens_saida):
            raise TetoTokensAtingido("teto_tokens")
