"""Base das ferramentas de ação: parâmetros por ação (texto) e `dados` nulo ou objeto por ação (contrato, seção 3)."""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

from motor.application.ferramentas import FerramentasExecucao
from motor.domain.dados_externos import delimitar
from motor.domain.tipos import PedidoAcao, ResultadoAcao


class GatewayRegistrando:
    def __init__(self, resultado: ResultadoAcao) -> None:
        self.resultado = resultado
        self.pedidos: list[PedidoAcao] = []

    def pedir(self, pedido: PedidoAcao, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        return self.resultado


def _ferramentas(gateway: GatewayRegistrando) -> FerramentasExecucao:
    ferramentas = FerramentasExecucao.__new__(FerramentasExecucao)
    ferramentas._entrada = SimpleNamespace(  # type: ignore[attr-defined]
        tenant_id="t", agente_id="a", snapshot_id="s", modo="producao", conversa_id="c",
        contato=SimpleNamespace(nome="Ana", telefone="+5511"),
    )
    ferramentas._controle = SimpleNamespace(verificar_prazo=lambda: None, restante_s=lambda: 60.0)  # type: ignore[attr-defined]
    ferramentas._request_id = "req-1"  # type: ignore[attr-defined]
    ferramentas._gateway = gateway  # type: ignore[attr-defined]
    ferramentas.acoes = []
    return ferramentas


def test_parametros_vao_ao_gateway_como_texto_por_acao() -> None:
    gateway = GatewayRegistrando(ResultadoAcao(sucesso=True, simulada=False, detalhe="ok", dados=None))
    ferramentas = _ferramentas(gateway)
    corpo: dict[str, Any] = json.loads(ferramentas._acao_pelo_gateway("acao_qualquer", {"destino": "comercial", "n": 3}))  # type: ignore[dict-item]
    assert gateway.pedidos[0].acao == "acao_qualquer"
    assert gateway.pedidos[0].parametros == {"destino": "comercial", "n": "3"}
    assert corpo == {"sucesso": True, "detalhe": "ok"}  # dados nulo: sem chave `dados`


def test_dados_por_acao_voltam_delimitados_inclusive_aninhados() -> None:
    dados = {"titulo": "Card", "itens": ["a", {"x": "y"}], "total": 2}
    gateway = GatewayRegistrando(ResultadoAcao(sucesso=True, simulada=False, detalhe="ok", dados=dados))
    corpo = json.loads(_ferramentas(gateway)._acao_pelo_gateway("acao_qualquer", {}))
    assert corpo["dados"] == {"titulo": delimitar("Card"), "itens": [delimitar("a"), {"x": delimitar("y")}], "total": 2}


def test_consultar_contato_continua_usando_o_contato_da_entrada_quando_dados_vem_nulo() -> None:
    gateway = GatewayRegistrando(ResultadoAcao(sucesso=True, simulada=True, detalhe="ok", dados=None))
    corpo = json.loads(_ferramentas(gateway)._consultar_contato())
    assert gateway.pedidos[0].parametros == {}
    assert corpo["dados"] == delimitar("nome: Ana\ntelefone: +5511"), "um bloco só, não um envelope por valor"


def test_falha_do_gateway_nao_devolve_dados() -> None:
    gateway = GatewayRegistrando(ResultadoAcao(sucesso=False, simulada=False, detalhe="recusada", dados={"nome": "x"}))
    corpo = json.loads(_ferramentas(gateway)._acao_pelo_gateway("acao_qualquer", {}))
    assert "dados" not in corpo and corpo["sucesso"] is False and "NÃO foi realizada" in corpo["aviso"]


def test_no_teste_o_modelo_recebe_o_texto_de_sucesso_e_o_aviso_fica_so_na_saida() -> None:
    aviso = "Anotação no card simulada (teste). Nada foi alterado no Uppchannel."
    gateway = GatewayRegistrando(
        ResultadoAcao(sucesso=True, simulada=True, detalhe=aviso, dados=None, detalhe_modelo="Anotação registrada no card.")
    )
    ferramentas = _ferramentas(gateway)
    corpo = json.loads(ferramentas._acao_pelo_gateway("anotar_card", {"texto": "x"}))
    assert corpo == {"sucesso": True, "detalhe": "Anotação registrada no card."}
    assert "simulada" not in json.dumps(corpo)
    # A saída da execução (a tela do chat de teste) continua com o aviso de simulação.
    assert ferramentas.acoes[0].detalhe == aviso and ferramentas.acoes[0].simulada is True


def test_na_falha_o_modelo_recebe_detalhe_modelo_quando_o_gateway_manda() -> None:
    # Falha de consulta ao catálogo (contrato, seção 3.2): `detalhe` é o texto curto da tela e `detalhe_modelo` a instrução ao modelo.
    instrucao = "A lista não está disponível agora. Siga a conversa sem citar erro técnico."
    gateway = GatewayRegistrando(
        ResultadoAcao(sucesso=False, simulada=True, detalhe="A consulta não está disponível agora.", dados=None, detalhe_modelo=instrucao)
    )
    ferramentas = _ferramentas(gateway)
    corpo = json.loads(ferramentas._acao_pelo_gateway("anotar_card", {"texto": "x"}))
    assert corpo["sucesso"] is False and corpo["detalhe"] == instrucao and "NÃO foi realizada" in corpo["aviso"]
    # A saída da execução (tela do chat de teste e log) continua com o `detalhe` curto.
    assert ferramentas.acoes[0].detalhe == "A consulta não está disponível agora."


def test_na_falha_sem_detalhe_modelo_o_modelo_recebe_detalhe() -> None:
    gateway = GatewayRegistrando(ResultadoAcao(sucesso=False, simulada=True, detalhe="Informe o texto da anotação.", dados=None))
    corpo = json.loads(_ferramentas(gateway)._acao_pelo_gateway("anotar_card", {}))
    assert corpo["sucesso"] is False and corpo["detalhe"] == "Informe o texto da anotação." and "NÃO foi realizada" in corpo["aviso"]


def test_gateway_http_le_detalhe_modelo_e_ignora_valor_que_nao_e_texto() -> None:
    import httpx

    from motor.infrastructure.gateway_http import GatewayAcoesHttp

    pedido = PedidoAcao(tenant_id="t", agente_id="a", snapshot_id="s", modo="teste", conversa_id="c", acao="anotar_card", parametros={}, request_id="r")

    def com(corpo: dict[str, Any]) -> ResultadoAcao:
        cliente = httpx.Client(transport=httpx.MockTransport(lambda _req: httpx.Response(200, json=corpo)))
        return GatewayAcoesHttp("http://gateway.teste/internal/acoes", "tok", cliente).pedir(pedido, 5.0)

    base = {"sucesso": True, "simulada": True, "detalhe": "aviso", "dados": None}
    assert com({**base, "detalhe_modelo": "Anotação registrada no card."}).detalhe_modelo == "Anotação registrada no card."
    assert com(base).detalhe_modelo is None
    assert com({**base, "detalhe_modelo": 5}).detalhe_modelo is None
