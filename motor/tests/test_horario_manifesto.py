"""HOR-5 (DEV-364), lado do motor: o manifesto lê `horario` opcional (C8).

Decisões do João (18/12): campo opcional, `versao_contrato` continua 1; faixas já juntadas pelo painel, fim até "24:00", horário
de Brasília; `horario` malformado NÃO recusa o manifesto: o motor ignora o campo, registra no log e o agente continua atendendo
sem o aviso. Os casos vêm de `contrato/manifesto-horario-casos.json`.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any, Callable
from zoneinfo import ZoneInfo

import pytest

from conftest import Cenario
from motor.domain.horario import FUSO_DO_HORARIO, FaixaHorario, dentro_do_horario
from motor.domain.tipos import VERSAO_CONTRATO, Manifesto

Corpo = Callable[..., dict[str, Any]]

CASOS = json.loads((Path(__file__).resolve().parents[2] / "contrato" / "manifesto-horario-casos.json").read_text(encoding="utf-8"))
EXEMPLO = json.loads((Path(__file__).resolve().parents[2] / "contrato" / "manifesto-exemplo.json").read_text(encoding="utf-8"))["execucao"]
BRASILIA = ZoneInfo("America/Sao_Paulo")


def _manifesto(**mudancas: Any) -> dict[str, Any]:
    return {**EXEMPLO, **mudancas}


def _linhas(log: Any) -> list[dict[str, Any]]:
    return [json.loads(l) for l in log.getvalue().splitlines() if l.strip()]


def test_manifesto_sem_horario_continua_valendo_e_nao_marca_nada() -> None:
    assert "horario" not in EXEMPLO
    m = Manifesto.de_dict(_manifesto())
    assert m.horario is None and m.horario_ignorado is False


def test_a_versao_do_contrato_continua_1() -> None:
    assert VERSAO_CONTRATO == 1
    valido = CASOS["validos"][0]["horario"]
    assert Manifesto.de_dict(_manifesto(versao_contrato=1, horario=valido)).horario is not None


@pytest.mark.parametrize("caso", CASOS["validos"], ids=lambda c: c["id"])
def test_horario_valido_vira_faixas_na_ordem_recebida(caso: dict[str, Any]) -> None:
    m = Manifesto.de_dict(_manifesto(horario=caso["horario"]))
    assert m.horario_ignorado is False
    assert m.horario == tuple(FaixaHorario(dia=f["dia"], inicio=f["inicio"], fim=f["fim"]) for f in caso["horario"]["faixas"])


def test_as_faixas_lidas_servem_a_funcao_dentro_ou_fora_no_horario_de_brasilia() -> None:
    assert FUSO_DO_HORARIO == "America/Sao_Paulo"
    m = Manifesto.de_dict(_manifesto(horario=CASOS["validos"][0]["horario"]))
    assert m.horario is not None
    # 18/12/2026 é sexta (dia 5): 22:00 a 24:00; sábado (dia 6): 00:00 a 02:00. A virada do dia é contínua.
    assert dentro_do_horario(m.horario, datetime(2026, 12, 18, 23, 59, tzinfo=BRASILIA)) is True
    assert dentro_do_horario(m.horario, datetime(2026, 12, 19, 0, 1, tzinfo=BRASILIA)) is True
    assert dentro_do_horario(m.horario, datetime(2026, 12, 19, 2, 0, tzinfo=BRASILIA)) is False
    assert dentro_do_horario(m.horario, datetime(2026, 12, 18, 21, 59, tzinfo=BRASILIA)) is False
    # O fuso do manifesto não muda a conta: o horário da equipe é sempre o de Brasília.
    outro = Manifesto.de_dict(_manifesto(horario=CASOS["validos"][0]["horario"], fuso="America/Manaus"))
    assert outro.horario == m.horario


@pytest.mark.parametrize("caso", CASOS["malformados"], ids=lambda c: c["id"])
def test_horario_malformado_nao_recusa_o_manifesto_o_campo_e_ignorado(caso: dict[str, Any]) -> None:
    m = Manifesto.de_dict(_manifesto(horario=caso["horario"]))
    assert m.horario is None, "malformado vale como sem horário: sem aviso e sem recusa na transferência"
    assert m.horario_ignorado is True
    # O resto do manifesto continua valendo.
    assert m.modelo == EXEMPLO["modelo"] and m.fuso == "America/Sao_Paulo"


def test_horario_nulo_vale_como_ausente() -> None:
    m = Manifesto.de_dict(_manifesto(horario=None))
    assert m.horario is None and m.horario_ignorado is False


def test_execucao_com_horario_malformado_atende_normalmente_e_registra_no_log(
    criar_motor: Any, cenario: Cenario, corpo: Corpo, log_capturado: Any
) -> None:
    motor = criar_motor()
    malformado = {"faixas": [{"dia": 9, "inicio": "08:00", "fim": "12:00"}]}
    saida = motor.ok(corpo(cenario.snapshot("teste", horario=malformado), "Qual é o horário de atendimento da loja?"))
    assert saida["status"] == "ok" and saida["codigo_falha"] is None
    linha = _linhas(log_capturado)[-1]
    assert linha["evento"] == "execucao" and linha["horario_ignorado"] is True
    # Só o sinal: o conteúdo do campo não vai para o log.
    assert "faixas" not in json.dumps(linha) and "08:00" not in json.dumps(linha)


def test_execucao_com_horario_valido_ou_sem_horario_nao_marca_o_log(
    criar_motor: Any, cenario: Cenario, corpo: Corpo, log_capturado: Any
) -> None:
    motor = criar_motor()
    for manifesto in ({"horario": CASOS["validos"][0]["horario"]}, {}):
        saida = motor.ok(corpo(cenario.snapshot("teste", **manifesto), "Qual é o horário de atendimento da loja?"))
        assert saida["status"] == "ok"
        assert "horario_ignorado" not in _linhas(log_capturado)[-1]
