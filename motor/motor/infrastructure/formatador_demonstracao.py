"""Formatador determinístico do modo demonstração: sem rede, sem modelo. Escolhido sempre que `MOTOR_MODO=demonstracao`."""

from __future__ import annotations

from ..application.portas import FabricaModelos, ResultadoFormatador
from ..domain.formatacao import formatar_demonstracao


class FormatadorDemonstracao:
    def formatar(
        self,
        *,
        resposta: str,
        instrucoes: str,
        fabrica: FabricaModelos,
        chave: str | None,
        modelo: str,
        esforco: str | None,
        temperatura: float | None,
        prazo_s: float,
    ) -> ResultadoFormatador:
        return ResultadoFormatador(mensagens=formatar_demonstracao(resposta))
