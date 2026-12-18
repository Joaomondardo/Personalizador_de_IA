"""Cliente do gateway de ações do painel, `POST {GATEWAY_URL}` (contrato, seção 3)."""

from __future__ import annotations

import json
import time

import httpx

from ..domain.erros import ErroGateway
from ..domain.tipos import PedidoAcao, ResultadoAcao

DETALHE_SEM_RESPOSTA = "O gateway de ações não respondeu; a ação não foi confirmada."
DETALHE_RECUSADO = "O gateway de ações devolveu erro; a ação não foi confirmada."
TAMANHO_MAXIMO_RESPOSTA = 1_000_000
# Parte do limite total reservada a cada fase curta (fila do pool, conexão e envio).
FRACAO_FASE_CURTA = 0.15


def limites_por_fase(tempo_total_s: float) -> httpx.Timeout:
    """O timeout do httpx vale por fase; a soma das fases aqui nunca passa do limite total."""
    curta = tempo_total_s * FRACAO_FASE_CURTA
    return httpx.Timeout(connect=curta, write=curta, pool=curta, read=tempo_total_s - 3 * curta)
# Falhas em que o pedido já foi enviado e a resposta não veio: o painel pode ter executado. Conexão (ConnectError, ConnectTimeout), fila do pool e
# escrita do corpo ficam de fora: o painel não recebeu o pedido inteiro.
_FALHAS_APOS_O_ENVIO = (httpx.ReadTimeout, httpx.ReadError, httpx.RemoteProtocolError)
DETALHE_RESPOSTA_INVALIDA = "O gateway de ações devolveu uma resposta inválida; a ação não foi confirmada."


class GatewayAcoesHttp:
    def __init__(self, url: str, token: str, cliente: httpx.Client | None = None) -> None:
        self._url = url
        self._token = token
        # Sem nova tentativa automática: uma ação nunca é pedida duas vezes pelo motor.
        self._cliente = cliente or httpx.Client(transport=httpx.HTTPTransport(retries=0))

    def fechar(self) -> None:
        self._cliente.close()

    def pedir(self, pedido: PedidoAcao, tempo_limite_s: float) -> ResultadoAcao:
        corpo = {
            "tenant_id": pedido.tenant_id,
            "agente_id": pedido.agente_id,
            "snapshot_id": pedido.snapshot_id,
            "modo": pedido.modo,
            "conversa_id": pedido.conversa_id,
            "acao": pedido.acao,
            "parametros": pedido.parametros,
        }
        cabecalhos = {"Authorization": f"Bearer {self._token}", "X-Request-Id": pedido.request_id}
        if tempo_limite_s <= 0:
            raise ErroGateway(DETALHE_SEM_RESPOSTA)
        prazo = time.monotonic() + tempo_limite_s
        status: int | None = None
        try:
            with self._cliente.stream(
                "POST", self._url, json=corpo, headers=cabecalhos, timeout=limites_por_fase(tempo_limite_s)
            ) as resposta:
                status = resposta.status_code
                blocos: list[bytes] = []
                tamanho = 0
                for bloco in resposta.iter_bytes():
                    tamanho += len(bloco)
                    # O limite é total: corpo lento ou grande demais também encerra o pedido.
                    if time.monotonic() > prazo or tamanho > TAMANHO_MAXIMO_RESPOSTA:
                        # O painel já respondeu 200: a ação pode ter sido executada.
                        raise ErroGateway(DETALHE_SEM_RESPOSTA, pode_ter_executado=status == 200)
                    blocos.append(bloco)
        except httpx.HTTPError as erro:
            # Só a queda DEPOIS do envio (leitura cortada) deixa a dúvida; sem resposta ou com status que não é 200 o painel não agiu.
            raise ErroGateway(DETALHE_SEM_RESPOSTA, pode_ter_executado=(status is None or status == 200) and isinstance(erro, _FALHAS_APOS_O_ENVIO)) from None
        if status != 200:
            raise ErroGateway(DETALHE_RECUSADO)
        try:
            dados = json.loads(b"".join(blocos))
            sucesso, simulada = dados["sucesso"], dados["simulada"]
            if not isinstance(sucesso, bool) or not isinstance(simulada, bool):
                raise ValueError("campos fora do contrato")
            extras = dados.get("dados")
            return ResultadoAcao(
                sucesso=sucesso,
                simulada=simulada,
                detalhe=str(dados.get("detalhe") or ""),
                dados=extras if isinstance(extras, dict) else None,
                detalhe_modelo=str(dados["detalhe_modelo"]) if isinstance(dados.get("detalhe_modelo"), str) and dados["detalhe_modelo"] else None,
                repetivel=dados.get("repetivel") is True and sucesso is False,
                despedida_enviada=dados.get("despedida_enviada") is True and sucesso is False,
            )
        except (ValueError, KeyError, TypeError):
            raise ErroGateway(DETALHE_RESPOSTA_INVALIDA) from None
