"""Data, hora e dia da semana no fuso do agente (habilidade `interpretar_datas`)."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DIAS_DA_SEMANA = (
    "segunda-feira",
    "terça-feira",
    "quarta-feira",
    "quinta-feira",
    "sexta-feira",
    "sábado",
    "domingo",
)


def descrever_momento(agora: datetime, fuso: str) -> dict[str, str]:
    """Converte `agora` para o fuso. Horário sem fuso é interpretado como já estando no fuso do agente."""
    zona = ZoneInfo(fuso)
    local = agora.replace(tzinfo=zona) if agora.tzinfo is None else agora.astimezone(zona)
    return {
        "data": local.strftime("%d/%m/%Y"),
        "hora": local.strftime("%H:%M"),
        "dia_da_semana": DIAS_DA_SEMANA[local.weekday()],
        "fuso": fuso,
        "data_iso": local.isoformat(timespec="seconds"),
    }


def fuso_valido(nome: str | None) -> bool:
    """Nome IANA que o `zoneinfo` conhece (ex.: `America/Sao_Paulo`). Vazio, desconhecido ou malformado: `False`, nunca erro."""
    if not nome or len(nome) > 64:
        return False
    try:
        ZoneInfo(nome)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        return False
    return True


MARCADOR_DATA_HORA = "{{DATA_HORA_ATUAL}}"
_ROTULO_FUSO = {"America/Sao_Paulo": "horário de Brasília"}


def texto_do_momento(agora: datetime, fuso: str) -> str:
    """Ex.: `13/12/2026, 14:05, domingo (horário de Brasília)`."""
    m = descrever_momento(agora, fuso)
    return f"{m['data']}, {m['hora']}, {m['dia_da_semana']} ({_ROTULO_FUSO.get(fuso, fuso)})"


# Única ocorrência que vale como marcador: a linha fixa do compilador (`prompt-compiler.ts`). Um marcador solto (por exemplo dentro
# de texto do cliente) nunca é trocado.
PREFIXO_LINHA_DATA_HORA = "Data, hora e dia da semana atuais (informados pelo sistema a cada conversa): "
LINHA_FIXA_DATA_HORA = PREFIXO_LINHA_DATA_HORA + MARCADOR_DATA_HORA


def injetar_momento(prompt: str, agora: datetime, fuso: str) -> str:
    """Troca o marcador da linha fixa do prompt compilado pela data e hora atuais.

    O compilador sempre escreve a linha fixa; um prompt sem ela não é alterado. O prompt compilado em si nunca muda (hash e
    versão são estáticos).
    """
    return prompt.replace(LINHA_FIXA_DATA_HORA, PREFIXO_LINHA_DATA_HORA + texto_do_momento(agora, fuso))
