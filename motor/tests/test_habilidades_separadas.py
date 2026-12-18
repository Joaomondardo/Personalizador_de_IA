"""Habilidades separadas (15/12/2026): uma ferramenta por habilidade de transferência e de CRM, com as consultas que vêm junto.

As versões publicadas antes (`transferir_atendimento`; `criar_card_crm` liberando as quatro ações) são cobertas por
`test_consultas_catalogo.py`, `test_acoes_crm.py` e `test_acoes_atendimento.py`, que seguem passando sem alteração.
"""

import json
from types import SimpleNamespace
from typing import Any

from motor.application.ferramentas import FerramentasExecucao
from motor.domain.tipos import Manifesto, ResultadoAcao

CONSULTAS_CRM = ("listar_paineis_crm", "consultar_painel_crm")


class Gateway:
    def __init__(self) -> None:
        self.pedidos: list[Any] = []

    def pedir(self, pedido: Any, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        return ResultadoAcao(sucesso=True, simulada=False, detalhe="ok", dados=None)


def _f(gateway: Gateway, habilidades: list[str], consultas: tuple[str, ...] = ()) -> FerramentasExecucao:
    f = FerramentasExecucao.__new__(FerramentasExecucao)
    f._entrada = SimpleNamespace(tenant_id="t", agente_id="a", snapshot_id="s", modo="producao", conversa_id="c", contato=SimpleNamespace(nome="Ana", telefone="+5511"))  # type: ignore[attr-defined]
    f._controle = SimpleNamespace(verificar_prazo=lambda: None, restante_s=lambda: 60.0)  # type: ignore[attr-defined]
    f._request_id = "req-1"  # type: ignore[attr-defined]
    f._gateway = gateway  # type: ignore[attr-defined]
    f._manifesto = SimpleNamespace(habilidades=habilidades, acoes_crm=(), consultas=consultas, acoes_por_habilidade=True)  # type: ignore[attr-defined]
    f.acoes = []
    f.chamadas = []
    return f


def _nomes(f: FerramentasExecucao) -> list[str]:
    return [d.nome for d in f.definicoes()]


def _tool(f: FerramentasExecucao, nome: str) -> Any:
    return next(d for d in f.definicoes() if d.nome == nome)


def test_manifesto_le_o_marcador_do_formato_por_habilidade() -> None:
    base = {
        "versao_contrato": 1, "provedor_id": None, "provedor_tipo": "openai", "modelo": "m", "esforco": None, "temperatura": None,
        "teto_tokens": None, "tempo_limite_s": 30, "habilidades": ["anotar_card"], "revisoes_base": [], "fuso": "America/Sao_Paulo",
    }
    assert Manifesto.de_dict(base).acoes_por_habilidade is False
    assert Manifesto.de_dict({**base, "acoes_por_habilidade": True}).acoes_por_habilidade is True
    assert Manifesto.de_dict({**base, "acoes_por_habilidade": "sim"}).acoes_por_habilidade is False


def test_cada_ferramenta_so_existe_com_a_sua_habilidade() -> None:
    g = Gateway()
    assert _nomes(_f(g, ["transferir_para_equipe"], ("listar_equipes",))) == ["transferir_para_equipe", "listar_equipes"]
    assert _nomes(_f(g, ["transferir_para_atendente"], ("listar_atendentes",))) == ["transferir_para_atendente", "listar_atendentes"]
    assert _nomes(_f(g, ["transferir_para_equipe", "transferir_para_atendente"], ("listar_equipes", "listar_atendentes"))) == [
        "transferir_para_equipe",
        "transferir_para_atendente",
        "listar_equipes",
        "listar_atendentes",
    ]
    # Criar não traz mover, anotar nem resultado.
    assert _nomes(_f(g, ["criar_card_crm"], CONSULTAS_CRM)) == ["criar_card_crm", *CONSULTAS_CRM]
    assert _nomes(_f(g, ["alterar_card_crm"], CONSULTAS_CRM)) == ["alterar_card_crm", *CONSULTAS_CRM]
    assert _nomes(_f(g, ["anotar_card"])) == ["anotar_card"]
    assert _nomes(_f(g, ["marcar_resultado_card"], CONSULTAS_CRM)) == ["marcar_resultado_card", *CONSULTAS_CRM]
    todas = ["criar_card_crm", "alterar_card_crm", "anotar_card", "marcar_resultado_card"]
    assert _nomes(_f(g, todas, CONSULTAS_CRM)) == [*todas, *CONSULTAS_CRM]


def test_consulta_sem_habilidade_dona_ou_fora_do_manifesto_nao_existe() -> None:
    g = Gateway()
    assert _nomes(_f(g, ["transferir_para_equipe"], ("listar_atendentes",))) == ["transferir_para_equipe"]
    assert _nomes(_f(g, ["anotar_card"], CONSULTAS_CRM)) == ["anotar_card"]
    assert _nomes(_f(g, ["transferir_para_equipe"], ())) == ["transferir_para_equipe"]


def test_parametros_por_id_nas_ferramentas_novas() -> None:
    g = Gateway()
    f = _f(g, ["transferir_para_equipe", "transferir_para_atendente", "criar_card_crm", "alterar_card_crm", "anotar_card", "marcar_resultado_card"], CONSULTAS_CRM)
    por = {d.nome: [p.nome for p in d.parametros] for d in f.definicoes()}
    assert por["transferir_para_equipe"] == ["id", "despedida"]
    assert por["transferir_para_atendente"] == ["id", "despedida"]
    assert por["criar_card_crm"] == ["painel_id", "etapa_id", "titulo", "descricao"]
    assert por["alterar_card_crm"] == ["etapa_id"]
    assert por["anotar_card"] == ["texto"]
    assert por["marcar_resultado_card"] == ["resultado", "motivo_id"]


def test_transferir_para_equipe_e_atendente_pedem_a_mesma_acao_do_gateway_com_o_tipo_fixo() -> None:
    g = Gateway()
    f = _f(g, ["transferir_para_equipe", "transferir_para_atendente"], ("listar_equipes", "listar_atendentes"))
    assert json.loads(_tool(f, "transferir_para_equipe").executar(id=""))["sucesso"] is False
    assert g.pedidos == []
    assert json.loads(_tool(f, "transferir_para_equipe").executar(id="eq-1", despedida="Tchau"))["sucesso"] is True
    assert (g.pedidos[0].acao, g.pedidos[0].parametros) == ("transferir_atendimento", {"tipo": "equipe", "id": "eq-1", "despedida": "Tchau"})
    # Uma transferência por execução, de qualquer tipo: a segunda (do outro tipo) já volta recusada sem ir ao gateway.
    assert "já foi tentada" in json.loads(_tool(f, "transferir_para_atendente").executar(id="u-1"))["detalhe"]
    assert len(g.pedidos) == 1
    assert [a.acao for a in f.acoes] == ["transferir_atendimento"]

    g2 = Gateway()
    f2 = _f(g2, ["transferir_para_atendente"], ("listar_atendentes",))
    _tool(f2, "transferir_para_atendente").executar(id="u-9")
    assert g2.pedidos[0].parametros == {"tipo": "atendente", "id": "u-9"}


def test_despedida_longa_recusada_localmente_sem_gastar_a_tentativa() -> None:
    g = Gateway()
    f = _f(g, ["transferir_para_equipe"], ("listar_equipes",))
    assert json.loads(_tool(f, "transferir_para_equipe").executar(id="eq-1", despedida="x" * 301))["sucesso"] is False
    assert g.pedidos == []
    assert json.loads(_tool(f, "transferir_para_equipe").executar(id="eq-1"))["sucesso"] is True


def test_ferramentas_de_crm_chamam_o_gateway_com_ids() -> None:
    g = Gateway()
    f = _f(g, ["criar_card_crm", "alterar_card_crm", "anotar_card", "marcar_resultado_card"], CONSULTAS_CRM)
    _tool(f, "criar_card_crm").executar(painel_id="p-1", etapa_id="et-1", titulo="Lead", descricao="")
    _tool(f, "alterar_card_crm").executar(etapa_id="et-2")
    _tool(f, "anotar_card").executar(texto="Quer proposta")
    _tool(f, "marcar_resultado_card").executar(resultado="perdido", motivo_id="mot-1")
    assert [(p.acao, p.parametros) for p in g.pedidos] == [
        ("criar_card_crm", {"painel_id": "p-1", "etapa_id": "et-1", "titulo": "Lead"}),
        ("alterar_card_crm", {"etapa_id": "et-2"}),
        ("anotar_card", {"texto": "Quer proposta"}),
        ("marcar_resultado_card", {"resultado": "perdido", "motivo_id": "mot-1"}),
    ]


def test_formato_antigo_nao_muda_criar_card_crm_libera_so_o_que_o_manifesto_lista() -> None:
    f = FerramentasExecucao.__new__(FerramentasExecucao)
    f._manifesto = SimpleNamespace(habilidades=["criar_card_crm"], acoes_crm=("criar_card_crm", "anotar_card"), consultas=CONSULTAS_CRM)  # type: ignore[attr-defined]
    assert _nomes(f) == ["criar_card_crm", "anotar_card", *CONSULTAS_CRM]
    sem_acoes = FerramentasExecucao.__new__(FerramentasExecucao)
    sem_acoes._manifesto = SimpleNamespace(habilidades=["criar_card_crm"], acoes_crm=(), consultas=CONSULTAS_CRM)  # type: ignore[attr-defined]
    assert _nomes(sem_acoes) == []
