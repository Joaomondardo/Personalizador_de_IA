"""Leitura dos números do atendimento, dos Gestores (contrato, seção 3.8)."""

import json
from types import SimpleNamespace
from typing import Any

from motor.application.ferramentas import FerramentasExecucao
from motor.domain.tipos import ACOES_COM_EFEITO, ResultadoAcao

LER = "ler_numeros_atendimento"
RECUSA = "Desculpe, não posso passar os números do atendimento por aqui."


class Gateway:
    def __init__(self, dados: dict[str, Any] | None, **extra: Any) -> None:
        self.resultado = ResultadoAcao(**{"sucesso": True, "simulada": False, "detalhe": "ok", "dados": dados, **extra})
        self.pedidos: list[Any] = []

    def pedir(self, pedido: Any, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        return self.resultado


def _f(gateway: Gateway, habilidades: list[str] | None = None) -> FerramentasExecucao:
    f = FerramentasExecucao.__new__(FerramentasExecucao)
    f._entrada = SimpleNamespace(tenant_id="t", agente_id="a", snapshot_id="s", modo="producao", conversa_id="c", contato=SimpleNamespace(nome="Ana", telefone="+5511"))  # type: ignore[attr-defined]
    f._controle = SimpleNamespace(verificar_prazo=lambda: None, restante_s=lambda: 60.0)  # type: ignore[attr-defined]
    f._request_id = "req-1"  # type: ignore[attr-defined]
    f._gateway = gateway  # type: ignore[attr-defined]
    f._manifesto = SimpleNamespace(habilidades=[LER] if habilidades is None else habilidades, consultas=())  # type: ignore[attr-defined]
    f.acoes = []
    f.chamadas = []
    return f


def _tool(f: FerramentasExecucao) -> Any:
    return next(d for d in f.definicoes() if d.nome == LER)


def _agora(**n: Any) -> dict[str, Any]:
    return {"abertos": 0, "esperando": 0, "parados": 0, "nao_lidas": 0, **n}


def _periodo(**n: Any) -> dict[str, Any]:
    return {
        "recebidos": 0, "concluidos": 0, "concluidos_so_robo": 0, "tempo_medio_atendimento_s": None, "medidos_tempo_atendimento": 0,
        "tempo_medio_primeira_resposta_s": None, "medidos_primeira_resposta": 0, **n,
    }  # fmt: skip


def _dados(**extra: Any) -> dict[str, Any]:
    periodo = {
        "nome": "hoje", "inicio": "2026-12-21", "fim": "2026-12-21", "em_andamento": True, "coletado_em": "2026-12-21T17:20:00.000Z",
        "total": _periodo(recebidos=12, concluidos=8, tempo_medio_atendimento_s=3725, medidos_tempo_atendimento=8, tempo_medio_primeira_resposta_s=45, medidos_primeira_resposta=2),
        "por_equipe": [{"nome": "Comercial", **_periodo(recebidos=12)}],
    }  # fmt: skip
    return {
        "situacao": "ok", "fuso": "America/Sao_Paulo", "avisos": [], "periodo": periodo,
        "agora": {"coletado_em": "2026-12-21T17:25:00.000Z", "total": _agora(abertos=5, esperando=3), "por_equipe": [{"nome": "Comercial", **_agora(abertos=5)}]},
        "indisponiveis": {"indicadores": ["tempo de espera", "abandonos"], "resposta": "O Uppchannel não entrega {indicador}, então não consigo informar."},
        **extra,
    }  # fmt: skip


def _corpo(dados: dict[str, Any] | None, **extra: Any) -> dict[str, Any]:
    return json.loads(_tool(_f(Gateway(dados, **extra))).executar())


def test_so_existe_com_a_habilidade_e_e_leitura() -> None:
    g = Gateway(_dados())
    assert [d.nome for d in _f(g, ["ler_atividade_agentes", LER]).definicoes()] == ["ler_atividade_agentes", LER]
    assert [d.nome for d in _f(g, ["consultar_base"]).definicoes()] == ["consultar_base"]
    assert LER not in ACOES_COM_EFEITO


def test_parametros_opcionais_sem_telefone_nem_empresa() -> None:
    g = Gateway(_dados())
    t = _tool(_f(g))
    assert [(p.nome, p.obrigatorio) for p in t.parametros] == [("periodo", False), ("inicio", False), ("fim", False), ("comparar", False)]
    t.executar(periodo=" ontem ", comparar="sim")
    assert (g.pedidos[0].acao, g.pedidos[0].parametros) == (LER, {"periodo": "ontem", "comparar": "sim"})


def test_dado_fresco_com_a_hora_da_empresa_os_tempos_por_extenso_e_em_quantos_foi_medido() -> None:
    corpo = _corpo(_dados())
    assert set(corpo) == {"sucesso", "numeros", "aviso"} and corpo["sucesso"] is True
    texto = corpo["numeros"]
    assert texto.count("<<<DADO_EXTERNO") == 1 and texto.count("DADO_EXTERNO>>>") == 1
    linhas = texto.split("\n")
    assert "AGORA (lido em 21/12/2026 às 14:25)" in linhas
    assert "TOTAL | abertos: 5 | esperando atendente: 3 | parados: 0 | mensagens não lidas: 0" in linhas
    assert "PERÍODO: 21/12/2026 a 21/12/2026 (hoje), lido em 21/12/2026 às 14:20, ainda não terminou" in linhas
    assert (
        "TOTAL | recebidos: 12 | concluídos: 8 | concluídos só pelo robô: 0 | tempo médio de atendimento: 1 h 2 min (medido em 8 atendimentos) | "
        "tempo médio até a primeira resposta: 45 s (medido em 2 atendimentos)"
    ) in linhas
    assert any(li.startswith("- Comercial | recebidos: 12") and "tempo médio de atendimento: não disponível" in li for li in linhas)


def test_dado_velho_e_conexao_recusada_levam_os_avisos_junto_dos_numeros() -> None:
    avisos = ["Estes números são de 21/12/2026 às 12:30 e podem estar desatualizados.", "A conexão com o Uppchannel precisa ser revista pela empresa."]
    texto = _corpo(_dados(desatualizado=True, avisos=avisos))["numeros"]
    assert [li for li in texto.split("\n") if li.startswith("AVISO: ")] == [f"AVISO: {a}" for a in avisos]
    assert "abertos: 5" in texto


def test_indisponivel_vem_com_a_resposta_pronta_e_nunca_como_zero() -> None:
    texto = _corpo(_dados())["numeros"]
    assert "O UPPCHANNEL NÃO ENTREGA: tempo de espera, abandonos. Se perguntarem, responda: O Uppchannel não entrega {indicador}, então não consigo informar." in texto


def test_sem_coleta_da_o_texto_e_nenhum_numero() -> None:
    corpo = _corpo({"situacao": "sem_coleta", "avisos": ["Ainda não tenho os números do atendimento."]})
    assert corpo["sucesso"] is False and corpo["resposta"] == "Ainda não tenho os números do atendimento."
    assert "numeros" not in corpo and "Não estime" in corpo["aviso"]


def test_sem_acesso_so_devolve_a_recusa() -> None:
    corpo = _corpo({**_dados(), "situacao": "sem_acesso", "resposta": RECUSA})
    assert set(corpo) == {"sucesso", "resposta", "aviso"} and corpo["resposta"] == RECUSA
    assert "exatamente" in corpo["aviso"]


def test_parte_que_nao_foi_lida_nao_vira_zero() -> None:
    texto = _corpo(_dados(agora=None))["numeros"]
    assert "AGORA: não disponível" in texto and "abertos: 0" not in texto
    periodo = {**_dados()["periodo"], "total": None}
    periodo.pop("por_equipe")
    texto = _corpo(_dados(periodo=periodo, equipes_nao_encontradas=["Fiscal"]))["numeros"]
    assert "TOTAL | não disponível" in texto and "recebidos" not in texto
    assert "EQUIPES ESCOLHIDAS PELA EMPRESA E NÃO ENCONTRADAS: Fiscal" in texto


def test_comparacao_atendentes_e_demonstracao() -> None:
    anterior = {**_dados()["periodo"], "inicio": "2026-12-20", "fim": "2026-12-20", "em_andamento": False}
    anterior["por_atendente"] = [{"nome": "Ana | x\ny", **_periodo(recebidos=1)}]
    texto = _corpo(_dados(periodo_anterior=anterior, demonstracao=True))["numeros"]
    assert "DEMONSTRAÇÃO: atendimentos fictícios." in texto
    assert "PERÍODO ANTERIOR: 20/12/2026 a 20/12/2026, lido em" in texto
    assert "POR ATENDENTE (ordem alfabética, não é ranking)\n- Ana x y | recebidos: 1" in texto


def test_falha_ou_formato_estranho_nunca_vira_numero() -> None:
    for corpo in (_corpo(None, sucesso=False), _corpo({"situacao": "ok"}), _corpo({"situacao": "outra"}), _corpo(None)):
        assert corpo["sucesso"] is False and "numeros" not in corpo
    corrigivel = _corpo(None, sucesso=False, repetivel=True)
    assert "período" in corrigivel["aviso"]
