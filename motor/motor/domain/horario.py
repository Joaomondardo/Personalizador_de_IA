"""Dentro ou fora do horário da equipe humana (docs/especificacoes/dev-364-horarios.md, seção 5).

O agente atende sempre; o horário é o da equipe e só serve para a regra da transferência e para informar o contato.
Regras: horário de Brasília; a faixa vale [início, fim); o fim pode ser "24:00" (fim do dia); dia sem faixa conta como fora;
24:00 de um dia e 00:00 do seguinte são contínuos (a faixa que passa da meia-noite é cadastrada em dois dias).

Sem horário cadastrado não há aviso nem recusa: quem chama não consulta esta função nesse caso. Por isso ela não tem
regra própria para a lista vazia (a regra antiga "sem faixas = sempre fora" não volta).
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

FUSO_DO_HORARIO = "America/Sao_Paulo"
_ZONA = ZoneInfo(FUSO_DO_HORARIO)


@dataclass(frozen=True)
class FaixaHorario:
    """Uma faixa do horário. `dia` vai de 0 (domingo) a 6 (sábado); `inicio` e `fim` em "HH:MM", com fim até "24:00"."""

    dia: int
    inicio: str
    fim: str


def _minutos(hhmm: str) -> int:
    hora, minuto = hhmm.split(":")
    return int(hora) * 60 + int(minuto)


def dentro_do_horario(faixas: Sequence[FaixaHorario], agora: datetime) -> bool:
    """`agora` convertido para o horário de Brasília cai em alguma faixa do mesmo dia? Instante sem fuso já vale como de Brasília."""
    local = agora.replace(tzinfo=_ZONA) if agora.tzinfo is None else agora.astimezone(_ZONA)
    dia = (local.weekday() + 1) % 7  # weekday(): segunda = 0; aqui domingo = 0
    minuto = local.hour * 60 + local.minute
    return any(f.dia == dia and _minutos(f.inicio) <= minuto < _minutos(f.fim) for f in faixas)
