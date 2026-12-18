"""Ferramentas do CRM (contrato, seção 3.4): só as liberadas pelo manifesto, limites conferidos antes do gateway, uma tentativa por ação."""

from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

from motor.application.ferramentas import (
    DETALHE_ACAO_JA_TENTADA,
    LIMITE_ANOTACAO_CARD,
    LIMITE_DESCRICAO_CARD,
    LIMITE_TITULO_CARD,
    FerramentasExecucao,
)
from motor.domain.tipos import ACOES_CRM, Manifesto, ResultadoAcao


class GatewayRegistrando:
    def __init__(self) -> None:
        self.pedidos: list[Any] = []

    def pedir(self, pedido: Any, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        return ResultadoAcao(sucesso=True, simulada=False, detalhe="ok", dados=None)


def _ferramentas(gateway: GatewayRegistrando, habilidades: list[str] | None = None, acoes_crm: tuple[str, ...] = ACOES_CRM) -> FerramentasExecucao:
    f = FerramentasExecucao.__new__(FerramentasExecucao)
    f._entrada = SimpleNamespace(  # type: ignore[attr-defined]
        tenant_id="t", agente_id="a", snapshot_id="s", modo="producao", conversa_id="c", contato=SimpleNamespace(nome="Ana", telefone="+5511")
    )
    f._controle = SimpleNamespace(verificar_prazo=lambda: None, restante_s=lambda: 60.0)  # type: ignore[attr-defined]
    f._request_id = "req-1"  # type: ignore[attr-defined]
    f._gateway = gateway  # type: ignore[attr-defined]
    f._manifesto = SimpleNamespace(habilidades=habilidades if habilidades is not None else ["criar_card_crm"], acoes_crm=acoes_crm)  # type: ignore[attr-defined]
    f.acoes = []
    f.chamadas = []
    return f


def _tool(f: FerramentasExecucao, nome: str) -> Any:
    return next(d for d in f.definicoes() if d.nome == nome)


def test_so_as_ferramentas_liberadas_no_manifesto_e_so_com_a_habilidade() -> None:
    g = GatewayRegistrando()
    assert [d.nome for d in _ferramentas(g).definicoes()] == list(ACOES_CRM)
    assert [d.nome for d in _ferramentas(g, acoes_crm=("criar_card_crm", "anotar_card")).definicoes()] == ["criar_card_crm", "anotar_card"]
    assert _ferramentas(g, acoes_crm=()).definicoes() == []
    assert not {d.nome for d in _ferramentas(g, habilidades=["consultar_base"]).definicoes()} & set(ACOES_CRM)
    # Nome desconhecido no manifesto não vira ferramenta.
    assert [d.nome for d in _ferramentas(g, acoes_crm=("inventada", "anotar_card")).definicoes()] == ["anotar_card"]


def test_parametros_das_ferramentas() -> None:
    f = _ferramentas(GatewayRegistrando())
    d = {x.nome: [(p.nome, p.obrigatorio) for p in x.parametros] for x in f.definicoes()}
    assert d == {
        "criar_card_crm": [("titulo", True), ("descricao", False)],
        "alterar_card_crm": [("etapa", True)],
        "anotar_card": [("texto", True)],
        "marcar_resultado_card": [("resultado", True), ("motivo", False)],
    }


def test_parametros_chegam_limpos_ao_gateway_e_vazio_opcional_some() -> None:
    g = GatewayRegistrando()
    f = _ferramentas(g)
    _tool(f, "criar_card_crm").executar(titulo="  Lead da Ana ", descricao="   ")
    _tool(f, "alterar_card_crm").executar(etapa=" proposta ")
    _tool(f, "anotar_card").executar(texto=" Pediu retorno ")
    _tool(f, "marcar_resultado_card").executar(resultado="perdido", motivo=" preco ")
    assert [(p.acao, p.parametros) for p in g.pedidos] == [
        ("criar_card_crm", {"titulo": "Lead da Ana"}),
        ("alterar_card_crm", {"etapa": "proposta"}),
        ("anotar_card", {"texto": "Pediu retorno"}),
        ("marcar_resultado_card", {"resultado": "perdido", "motivo": "preco"}),
    ]
    g2 = GatewayRegistrando()
    _tool(_ferramentas(g2), "marcar_resultado_card").executar(resultado="ganho", motivo="")
    assert g2.pedidos[0].parametros == {"resultado": "ganho"}


def test_recusas_locais_nao_chegam_ao_gateway_nem_gastam_a_tentativa() -> None:
    g = GatewayRegistrando()
    f = _ferramentas(g)
    casos = [
        ("criar_card_crm", {"titulo": "  "}),
        ("criar_card_crm", {"titulo": "x" * (LIMITE_TITULO_CARD + 1)}),
        ("criar_card_crm", {"titulo": "ok", "descricao": "y" * (LIMITE_DESCRICAO_CARD + 1)}),
        ("alterar_card_crm", {"etapa": ""}),
        ("anotar_card", {"texto": ""}),
        ("anotar_card", {"texto": "z" * (LIMITE_ANOTACAO_CARD + 1)}),
        ("marcar_resultado_card", {"resultado": ""}),
    ]
    for nome, args in casos:
        corpo = json.loads(_tool(f, nome).executar(**args))
        assert corpo["sucesso"] is False, (nome, args)
    assert g.pedidos == [] and f.acoes == []
    assert json.loads(_tool(f, "criar_card_crm").executar(titulo="ok"))["sucesso"] is True


def test_cada_acao_so_e_tentada_uma_vez_por_execucao() -> None:
    g = GatewayRegistrando()
    f = _ferramentas(g)
    for nome, args in (("criar_card_crm", {"titulo": "a"}), ("alterar_card_crm", {"etapa": "x"}), ("anotar_card", {"texto": "a"}), ("marcar_resultado_card", {"resultado": "ganho"})):
        assert json.loads(_tool(f, nome).executar(**args))["sucesso"] is True
        segunda = json.loads(_tool(f, nome).executar(**args))
        assert segunda["sucesso"] is False and DETALHE_ACAO_JA_TENTADA in segunda["detalhe"]
    assert len(g.pedidos) == 4


def test_manifesto_le_acoes_crm_de_forma_tolerante() -> None:
    base: dict[str, Any] = {
        "versao_contrato": 1, "provedor_id": None, "provedor_tipo": "openai", "modelo": "m", "esforco": None, "formatacao": None,
        "teto_tokens": None, "tempo_limite_s": 60, "habilidades": ["criar_card_crm"], "revisoes_base": [], "fuso": "America/Sao_Paulo",
    }
    assert Manifesto.de_dict(base).acoes_crm == ()
    assert Manifesto.de_dict({**base, "acoes_crm": ["anotar_card", "criar_card_crm", "inventada"]}).acoes_crm == ("criar_card_crm", "anotar_card")
    assert Manifesto.de_dict({**base, "acoes_crm": "criar_card_crm"}).acoes_crm == ()
    assert Manifesto.de_dict({**base, "acoes_crm": [1, 2]}).acoes_crm == ()
