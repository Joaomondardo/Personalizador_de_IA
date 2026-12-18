"""Resposta determinística do modo demonstração para a consulta de teste da base: sem rede, sem modelo, consumo zero.

Escolhida sempre que `MOTOR_MODO=demonstracao`. Devolve o início do trecho mais semelhante, com o prefixo de demonstração.
(O `ModeloDemonstracao` do agente não serve: o roteiro dele gira em torno da ferramenta `consultar_base`.)
"""

from __future__ import annotations

from ..application.portas import PedidoResposta, ResultadoResposta
from ..domain.resposta_base import MAX_CARACTERES_RESPOSTA_DEMONSTRACAO, PREFIXO_DEMONSTRACAO, cortar_resposta


class ResponderBaseDemonstracao:
    def responder(self, pedido: PedidoResposta) -> ResultadoResposta:
        melhor = pedido.trechos[0].texto if pedido.trechos else ""
        return ResultadoResposta(texto=PREFIXO_DEMONSTRACAO + cortar_resposta(melhor, MAX_CARACTERES_RESPOSTA_DEMONSTRACAO))
