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


_SIGLA_DO_DIA = {0: "dom", 1: "seg", 2: "ter", 3: "qua", 4: "qui", 5: "sex", 6: "sáb"}
_ORDEM_DOS_DIAS = (1, 2, 3, 4, 5, 6, 0)  # a semana do horário comercial começa na segunda


def _hora_curta(hhmm: str) -> str:
    """"08:00" vira "8h", "13:30" vira "13h30", "24:00" vira "24h"."""
    hora, minuto = hhmm.split(":")
    return f"{int(hora)}h" if minuto == "00" else f"{int(hora)}h{minuto}"


def _lista_com_e(itens: Sequence[str]) -> str:
    return itens[0] if len(itens) == 1 else ", ".join(itens[:-1]) + " e " + itens[-1]


def resumir_horario(faixas: Sequence[FaixaHorario]) -> str:
    """Horário da equipe em uma frase curta, para a despedida (limite de 300 caracteres): "seg a sex, 8h às 12h e 13h às 18h; sáb, 8h às 12h".

    Dias seguidos com as mesmas faixas viram um intervalo ("seg a sex"); dois dias seguidos, "seg e ter"; os demais, um a um. Dia sem faixa não
    aparece. Lista vazia devolve "" (quem chama então usa a versão sem horário).
    """
    por_dia: dict[int, tuple[str, ...]] = {}
    for dia in _ORDEM_DOS_DIAS:
        do_dia = sorted((f for f in faixas if f.dia == dia), key=lambda f: (f.inicio, f.fim))
        if do_dia:
            por_dia[dia] = tuple(f"{_hora_curta(f.inicio)} às {_hora_curta(f.fim)}" for f in do_dia)
    grupos: list[tuple[list[int], tuple[str, ...]]] = []
    for dia in _ORDEM_DOS_DIAS:
        if dia not in por_dia:
            continue
        ultimo = grupos[-1] if grupos else None
        seguido = ultimo is not None and _ORDEM_DOS_DIAS.index(ultimo[0][-1]) + 1 == _ORDEM_DOS_DIAS.index(dia)
        if ultimo is not None and seguido and ultimo[1] == por_dia[dia]:
            ultimo[0].append(dia)
        else:
            grupos.append(([dia], por_dia[dia]))
    partes = []
    for dias, horas in grupos:
        nomes = [_SIGLA_DO_DIA[d] for d in dias]
        texto_dias = nomes[0] if len(nomes) == 1 else f"{nomes[0]} e {nomes[1]}" if len(nomes) == 2 else f"{nomes[0]} a {nomes[-1]}"
        partes.append(f"{texto_dias}, {_lista_com_e(horas)}")
    return "; ".join(partes)
