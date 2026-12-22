"""Linhas calculadas pelo sistema que entram no fim variável das instruções, a cada execução (`contrato/README.md`).

Ficam na seção "Data e hora", a última parte variável: o texto estável do prompt continua idêntico entre chamadas (cache de prefixo) e a
versão gravada nunca muda. Prompt sem a linha fixa da data (versões muito antigas) não é alterado.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import datetime

from .datas import PREFIXO_LINHA_DATA_HORA
from .horario import FaixaHorario, dentro_do_horario

# A linha da data e as que já entraram depois dela. O título só existe onde o compilador o escreve: no texto do cliente o `#` é escapado.
_SECAO_DATA_HORA = re.compile(r"^## Data e hora\n" + re.escape(PREFIXO_LINHA_DATA_HORA) + r"[^\n]*(?:\n[^\n]+)*", re.MULTILINE)
_SECAO_SAUDACAO = re.compile(r"^## Saudação(?: e encerramento)?$", re.MULTILINE)

# Memória por contato: o modelo recebe as mensagens dos atendimentos anteriores e não teria como saber que o atendimento é outro.
# Texto aprovado pelo João em 22/12.
AVISO_ATENDIMENTO_NOVO = (
    "Esta é a primeira mensagem de um atendimento novo. As mensagens anteriores são de outros atendimentos deste contato. "
    "Cumprimente de novo, usando a saudação."
)

# Trecho da instrução do horário (`INSTRUCAO_HORARIO_ATENDIMENTO` no compilador) que manda o modelo ler a linha. Só a versão compilada com ele
# a recebe: o agente publicado antes não muda até ser publicado de novo.
FRASE_EQUIPE_AGORA = 'use a linha "Equipe agora"'
EQUIPE_EM_ATENDIMENTO = "Equipe agora: em atendimento."
EQUIPE_FORA_DO_HORARIO = "Equipe agora: fora do horário."


def injetar_situacao_da_equipe(prompt: str, horario: Sequence[FaixaHorario] | None, agora: datetime) -> str:
    """Diz se a equipe está atendendo em `agora` (horário de Brasília). Sem horário cadastrado, nada muda."""
    if not horario or FRASE_EQUIPE_AGORA not in prompt:
        return prompt
    return acrescentar_linha(prompt, EQUIPE_EM_ATENDIMENTO if dentro_do_horario(horario, agora) else EQUIPE_FORA_DO_HORARIO)


def acrescentar_linha(prompt: str, linha: str) -> str:
    """Põe `linha` no fim da seção "Data e hora"."""
    return _SECAO_DATA_HORA.sub(lambda m: f"{m.group(0)}\n{linha}", prompt, count=1)


def tem_saudacao(prompt: str) -> bool:
    """O agente tem saudação nas instruções? Sem ela (versão antiga ou só encerramento), o aviso não teria o que mandar usar."""
    return _SECAO_SAUDACAO.search(prompt) is not None
