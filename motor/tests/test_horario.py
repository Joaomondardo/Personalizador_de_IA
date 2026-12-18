"""Dentro ou fora do horário da equipe (domain/horario.py; docs/especificacoes/dev-364-horarios.md, seção 5).

Borda [início, fim), horário de Brasília, dia sem faixa = fora, 24:00 de um dia e 00:00 do seguinte contínuos.
Datas usadas: 14/12/2026 é segunda-feira; 18/12/2026, sexta; 19/12/2026, sábado; 20/12/2026, domingo.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from motor.domain.horario import FUSO_DO_HORARIO, FaixaHorario, dentro_do_horario

BRASILIA = timezone(timedelta(hours=-3))
SEGUNDA, SEXTA, SABADO, DOMINGO = 1, 5, 6, 0


def _em(dia: int, hora: int, minuto: int = 0) -> datetime:
    return datetime(2026, 12, dia, hora, minuto, tzinfo=BRASILIA)


def test_fuso_e_o_de_brasilia() -> None:
    assert FUSO_DO_HORARIO == "America/Sao_Paulo"


def test_borda_inicio_dentro_e_fim_fora() -> None:
    faixas = [FaixaHorario(SEGUNDA, "08:00", "18:00")]
    assert dentro_do_horario(faixas, _em(14, 17, 59)) is True
    assert dentro_do_horario(faixas, _em(14, 18, 0)) is False
    assert dentro_do_horario(faixas, _em(14, 8, 0)) is True
    assert dentro_do_horario(faixas, _em(14, 7, 59)) is False


def test_24h_de_um_dia_e_00h_do_seguinte_sao_continuos() -> None:
    faixas = [FaixaHorario(SEXTA, "22:00", "24:00"), FaixaHorario(SABADO, "00:00", "02:00")]
    assert dentro_do_horario(faixas, _em(18, 23, 59)) is True
    assert dentro_do_horario(faixas, _em(19, 0, 0)) is True
    assert dentro_do_horario(faixas, _em(19, 1, 59)) is True
    assert dentro_do_horario(faixas, _em(19, 2, 0)) is False


def test_24h_sem_faixa_no_dia_seguinte_e_fora() -> None:
    faixas = [FaixaHorario(SEXTA, "22:00", "24:00")]
    assert dentro_do_horario(faixas, _em(18, 23, 59)) is True
    assert dentro_do_horario(faixas, _em(19, 0, 0)) is False


def test_dia_sem_faixa_e_fora() -> None:
    faixas = [FaixaHorario(SEGUNDA, "00:00", "24:00")]
    assert dentro_do_horario(faixas, _em(20, 12, 0)) is False
    assert dentro_do_horario(faixas, _em(14, 12, 0)) is True


def test_domingo_e_o_dia_0() -> None:
    faixas = [FaixaHorario(DOMINGO, "09:00", "12:00")]
    assert dentro_do_horario(faixas, _em(20, 10, 0)) is True
    assert dentro_do_horario(faixas, _em(14, 10, 0)) is False


def test_varias_faixas_no_mesmo_dia() -> None:
    faixas = [FaixaHorario(SEGUNDA, "08:00", "12:00"), FaixaHorario(SEGUNDA, "13:00", "18:00")]
    assert dentro_do_horario(faixas, _em(14, 11, 59)) is True
    assert dentro_do_horario(faixas, _em(14, 12, 30)) is False
    assert dentro_do_horario(faixas, _em(14, 13, 0)) is True


def test_instante_em_outro_fuso_e_convertido_para_brasilia() -> None:
    faixas = [FaixaHorario(SEXTA, "08:00", "18:00")]
    assert dentro_do_horario(faixas, datetime(2026, 12, 18, 20, 59, tzinfo=timezone.utc)) is True
    assert dentro_do_horario(faixas, datetime(2026, 12, 18, 21, 0, tzinfo=timezone.utc)) is False
    # 02:00 UTC de sábado ainda é 23:00 de sexta em Brasília.
    noite = [FaixaHorario(SEXTA, "22:00", "24:00")]
    assert dentro_do_horario(noite, datetime(2026, 12, 19, 2, 0, tzinfo=timezone.utc)) is True


def test_instante_sem_fuso_vale_como_horario_de_brasilia() -> None:
    faixas = [FaixaHorario(SEGUNDA, "08:00", "18:00")]
    assert dentro_do_horario(faixas, datetime(2026, 12, 14, 17, 59)) is True
    assert dentro_do_horario(faixas, datetime(2026, 12, 14, 18, 0)) is False
