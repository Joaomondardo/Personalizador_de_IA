"""Transferência fora do horário da EQUIPE (DEV-364, HOR-6; decisão do João, 21/12).

O agente atende 24 horas sempre. Só a transferência olha o horário da equipe (manifesto `horario`): fora do horário e sem despedida, a 1ª
tentativa é recusada (sem efetivar a ação) e a 2ª transfere de verdade com o aviso padrão. Dentro do horário, com despedida escrita, ou sem
`horario` no manifesto, nada muda. O horário da empresa NUNCA comanda a transferência. O contador da recusa é próprio, independente das
correções do gateway.

Agenda dos testes: 08:00–12:00 e 13:00–18:00, segunda-feira 21/12/2026 (horário de Brasília). Textos de recusa e de aviso: aprovados pelo João em 21/12.
"""

from __future__ import annotations

import json
from datetime import datetime
from types import SimpleNamespace
from typing import Any, Callable
from zoneinfo import ZoneInfo

import pytest
from conftest import Cenario, GatewayFalso, MotorDeTeste
from langchain_core.messages import ToolMessage
from modelos_falsos import FabricaFalsa
from motor.application.ferramentas import (
    AVISO_FORA_DO_HORARIO_SEM_HORARIO,
    DETALHE_ACAO_JA_TENTADA,
    DETALHE_EQUIPE_FORA_DO_HORARIO,
    LIMITE_DESPEDIDA,
    MAX_CORRECOES_POR_ACAO,
    FerramentasExecucao,
)
from motor.domain.horario import FaixaHorario, dentro_do_horario, resumir_horario
from motor.domain.tipos import MODO_TESTE, ResultadoAcao

BRASILIA = ZoneInfo("America/Sao_Paulo")
SEGUNDA = (2026, 12, 21)
TERCA = (2026, 12, 22)
COMERCIAL = (FaixaHorario(1, "08:00", "12:00"), FaixaHorario(1, "13:00", "18:00"))
Corpo = Callable[..., dict[str, Any]]


def _agora(hora: int, minuto: int, dia: tuple[int, int, int] = SEGUNDA) -> datetime:
    return datetime(*dia, hora, minuto, tzinfo=BRASILIA)


class _Gateway:
    def __init__(self) -> None:
        self.pedidos: list[Any] = []

    def pedir(self, pedido: Any, tempo_limite_s: float) -> ResultadoAcao:
        self.pedidos.append(pedido)
        return ResultadoAcao(sucesso=True, simulada=False, detalhe="ok", dados=None)


def _ferramentas(horario: Any, agora: datetime, *, gateway: _Gateway | None = None, empresa: Any = None, modo: str = MODO_TESTE) -> FerramentasExecucao:
    f = FerramentasExecucao.__new__(FerramentasExecucao)
    f._entrada = SimpleNamespace(  # type: ignore[attr-defined]
        tenant_id="t", agente_id="a", snapshot_id="s", modo=modo, conversa_id="c", contato=SimpleNamespace(nome="Ana", telefone="+5511"),
        agora=agora, empresa=empresa,
    )
    f._controle = SimpleNamespace(verificar_prazo=lambda: None, restante_s=lambda: 60.0)  # type: ignore[attr-defined]
    f._request_id = "req-1"  # type: ignore[attr-defined]
    f._gateway = gateway or _Gateway()  # type: ignore[attr-defined]
    f._agora = lambda: agora  # type: ignore[attr-defined]
    f._manifesto = SimpleNamespace(habilidades=["transferir_para_equipe"], horario=horario, fuso="America/Sao_Paulo")  # type: ignore[attr-defined]
    f.acoes = []
    f.chamadas = []
    return f


def _transferir(f: FerramentasExecucao, despedida: str = "") -> dict[str, Any]:
    definicao = next(d for d in f.definicoes() if d.nome == "transferir_para_equipe")
    return json.loads(definicao.executar(id="eq-1", despedida=despedida))


# ---------- a regra "dentro ou fora" na agenda 08–12 e 13–18 ----------


@pytest.mark.parametrize(
    ("hora", "minuto", "dentro"),
    [(7, 59, False), (8, 0, True), (11, 59, True), (12, 0, False), (13, 0, True), (17, 59, True), (18, 0, False)],
)
def test_bordas_da_agenda_inicio_vale_e_fim_nao(hora: int, minuto: int, dentro: bool) -> None:
    assert dentro_do_horario(COMERCIAL, _agora(hora, minuto)) is dentro


@pytest.mark.parametrize(("hora", "minuto", "dentro"), [(7, 59, False), (8, 0, True), (11, 59, True), (12, 0, False), (13, 0, True), (17, 59, True), (18, 0, False)])
def test_a_transferencia_sem_despedida_segue_a_agenda_nas_bordas(hora: int, minuto: int, dentro: bool) -> None:
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(hora, minuto), gateway=gateway)
    resposta = _transferir(f)
    if dentro:
        assert resposta["sucesso"] is True and len(gateway.pedidos) == 1
        assert "despedida" not in gateway.pedidos[0].parametros
    else:
        assert resposta["sucesso"] is False and resposta["detalhe"] == DETALHE_EQUIPE_FORA_DO_HORARIO and gateway.pedidos == []


def test_virada_da_meia_noite_com_as_faixas_em_dois_dias() -> None:
    faixas = (FaixaHorario(1, "22:00", "24:00"), FaixaHorario(2, "00:00", "02:00"))
    assert dentro_do_horario(faixas, _agora(23, 59)) is True
    assert dentro_do_horario(faixas, _agora(0, 0, TERCA)) is True
    assert dentro_do_horario(faixas, _agora(1, 59, TERCA)) is True
    assert dentro_do_horario(faixas, _agora(2, 0, TERCA)) is False
    assert dentro_do_horario(faixas, _agora(21, 59)) is False
    # E a transferência segue a mesma conta na virada: 23:59 e 00:01 dentro, 02:00 fora.
    for agora, dentro in ((_agora(23, 59), True), (_agora(0, 1, TERCA), True), (_agora(2, 0, TERCA), False)):
        gateway = _Gateway()
        assert _transferir(_ferramentas(faixas, agora, gateway=gateway))["sucesso"] is dentro


# ---------- a regra fora do horário: uma correção, depois UMA transferência com o aviso ----------


def test_uma_correcao_e_depois_uma_unica_transferencia_com_o_aviso_padrao() -> None:
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(19, 0), gateway=gateway)
    primeira = _transferir(f)
    assert primeira["sucesso"] is False and primeira["detalhe"] == DETALHE_EQUIPE_FORA_DO_HORARIO
    assert gateway.pedidos == [] and f.acoes == []  # nada efetivado, nenhuma ação registrada
    segunda = _transferir(f)
    assert segunda["sucesso"] is True and len(gateway.pedidos) == 1
    despedida = gateway.pedidos[0].parametros["despedida"]
    assert despedida == "Vou passar você para a nossa equipe, que atende seg, 8h às 12h e 13h às 18h. Assim que ela voltar, responde por aqui."
    assert len(despedida) <= LIMITE_DESPEDIDA
    # Uma transferência por execução: a terceira tentativa volta recusada, sem chamar o gateway de novo.
    terceira = _transferir(f)
    assert terceira["sucesso"] is False and terceira["detalhe"] == DETALHE_ACAO_JA_TENTADA and len(gateway.pedidos) == 1


def test_com_despedida_escrita_fora_do_horario_transfere_na_hora_com_ela() -> None:
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(19, 0), gateway=gateway)
    assert _transferir(f, "A equipe volta amanhã às 8h, falo com você de novo.")["sucesso"] is True
    assert gateway.pedidos[0].parametros["despedida"] == "A equipe volta amanhã às 8h, falo com você de novo."


def test_despedida_de_so_espacos_conta_como_sem_despedida() -> None:
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(19, 0), gateway=gateway)
    assert _transferir(f, "   ")["sucesso"] is False and gateway.pedidos == []


def test_o_contador_da_recusa_e_independente_das_correcoes_do_gateway() -> None:
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(19, 0), gateway=gateway)
    # O modelo já gastou duas correções do gateway nesta execução (uma a menos que o máximo): a recusa do horário ainda acontece uma vez.
    f.correcoes["transferir_atendimento"] = MAX_CORRECOES_POR_ACAO - 1
    assert _transferir(f)["detalhe"] == DETALHE_EQUIPE_FORA_DO_HORARIO
    assert f.correcoes["transferir_atendimento"] == MAX_CORRECOES_POR_ACAO - 1  # a recusa do horário não contou como correção do gateway
    assert _transferir(f)["sucesso"] is True and len(gateway.pedidos) == 1


def test_horario_enorme_vai_na_versao_sem_horario_do_aviso() -> None:
    # Cada dia com faixas diferentes, para o resumo não juntar os dias e passar de 300 caracteres.
    muitos = tuple(FaixaHorario(dia, f"{h:02d}:{dia * 5:02d}", f"{h:02d}:{dia * 5 + 20:02d}") for dia in (1, 2, 3, 4, 5, 6, 0) for h in (6, 8, 10, 12, 14, 16, 18, 20))
    assert len("Vou passar você para a nossa equipe, que atende " + resumir_horario(muitos) + ". Assim que ela voltar, responde por aqui.") > LIMITE_DESPEDIDA
    gateway = _Gateway()
    f = _ferramentas(muitos, _agora(5, 0), gateway=gateway)
    _transferir(f)
    _transferir(f)
    assert gateway.pedidos[0].parametros["despedida"] == AVISO_FORA_DO_HORARIO_SEM_HORARIO


# ---------- sem horário, horário malformado e os dois horários independentes ----------


@pytest.mark.parametrize("horario", [None, ()], ids=["manifesto sem horario", "horario ignorado por malformado"])
def test_sem_horario_a_transferencia_e_como_sempre(horario: Any) -> None:
    gateway = _Gateway()
    f = _ferramentas(horario, _agora(3, 0), gateway=gateway)
    assert _transferir(f)["sucesso"] is True and len(gateway.pedidos) == 1 and "despedida" not in gateway.pedidos[0].parametros


def test_empresa_aberta_com_equipe_fechada_a_equipe_manda() -> None:
    empresa = SimpleNamespace(dados="Situação agora: aberta.")
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(19, 0), gateway=gateway, empresa=empresa)
    assert _transferir(f)["detalhe"] == DETALHE_EQUIPE_FORA_DO_HORARIO and gateway.pedidos == []


def test_empresa_fechada_com_equipe_aberta_a_equipe_manda() -> None:
    empresa = SimpleNamespace(dados="Situação agora: fechada.")
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(9, 0), gateway=gateway, empresa=empresa)
    assert _transferir(f)["sucesso"] is True and len(gateway.pedidos) == 1


def test_em_producao_vale_o_relogio_real_e_nao_o_horario_simulado_da_entrada() -> None:
    gateway = _Gateway()
    f = _ferramentas(COMERCIAL, _agora(9, 0), gateway=gateway, modo="producao")
    f._agora = lambda: _agora(19, 0)  # type: ignore[attr-defined]
    assert _transferir(f)["detalhe"] == DETALHE_EQUIPE_FORA_DO_HORARIO


# ---------- o resumo do horário que vai na despedida ----------


def test_resumo_agrupa_dias_seguidos_com_as_mesmas_faixas() -> None:
    faixas = tuple(FaixaHorario(d, "08:00", "12:00") for d in (1, 2, 3, 4, 5)) + tuple(FaixaHorario(d, "13:30", "18:00") for d in (1, 2, 3, 4, 5)) + (FaixaHorario(6, "08:00", "12:00"),)
    assert resumir_horario(faixas) == "seg a sex, 8h às 12h e 13h30 às 18h; sáb, 8h às 12h"
    assert resumir_horario((FaixaHorario(1, "08:00", "12:00"), FaixaHorario(2, "08:00", "12:00"))) == "seg e ter, 8h às 12h"
    assert resumir_horario((FaixaHorario(0, "00:00", "24:00"),)) == "dom, 0h às 24h"
    assert resumir_horario(()) == ""


# ---------- fluxo completo: o agente atende sempre, e o gateway só vê a transferência única ----------


def test_pergunta_de_produto_fora_do_horario_e_respondida_normalmente(criar_motor: Any, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso) -> None:
    horario = {"faixas": [{"dia": 1, "inicio": "08:00", "fim": "12:00"}, {"dia": 1, "inicio": "13:00", "fim": "18:00"}]}
    motor: MotorDeTeste = criar_motor(fabricas={"demonstracao": FabricaFalsa(lambda mensagens, resultados: "O plano básico inclui 3 usuários.")})
    snapshot = cenario.snapshot("teste", horario=horario, habilidades=["transferir_para_equipe"])
    saida = motor.ok(corpo(snapshot, "O que o plano básico inclui?", agora=_agora(22, 30).isoformat()))
    assert saida["status"] == "ok" and saida["resposta"].endswith("O plano básico inclui 3 usuários.") and gateway.pedidos == []


def test_fluxo_completo_fora_do_horario_o_modelo_corrige_e_o_gateway_recebe_uma_transferencia(
    criar_motor: Any, cenario: Cenario, corpo: Corpo, gateway: GatewayFalso
) -> None:
    horario = {"faixas": [{"dia": 1, "inicio": "08:00", "fim": "12:00"}, {"dia": 1, "inicio": "13:00", "fim": "18:00"}]}

    def roteiro(mensagens: Any, resultados: list[ToolMessage]) -> Any:
        if len(resultados) < 2:
            return ("transferir_para_equipe", {"id": "eq-1", "despedida": ""})  # o modelo insiste sem despedida
        return "Pronto."

    motor: MotorDeTeste = criar_motor(fabricas={"demonstracao": FabricaFalsa(roteiro)})
    snapshot = cenario.snapshot("teste", horario=horario, habilidades=["transferir_para_equipe"])
    saida = motor.ok(corpo(snapshot, "quero falar com uma pessoa", agora=_agora(22, 30).isoformat()))
    assert len(gateway.pedidos) == 1 and gateway.pedidos[0]["corpo"]["acao"] == "transferir_atendimento"
    assert gateway.pedidos[0]["corpo"]["parametros"]["despedida"].startswith("Vou passar você para a nossa equipe")
    assert saida["acoes"][0]["acao"] == "transferir_atendimento"
