"""Linhas calculadas pelo sistema que entram no fim variável das instruções, a cada execução (`contrato/README.md`).

Ficam na seção "Data e hora", a última parte variável: o texto estável do prompt continua idêntico entre chamadas (cache de prefixo) e a
versão gravada nunca muda. Prompt sem a linha fixa da data (versões muito antigas) não é alterado.
"""

from __future__ import annotations

import re

from .datas import PREFIXO_LINHA_DATA_HORA

# O título só existe onde o compilador o escreve: no texto do cliente o `#` é escapado pelo painel.
_LINHA_DATA_HORA = re.compile(r"^## Data e hora\n" + re.escape(PREFIXO_LINHA_DATA_HORA) + r"[^\n]*$", re.MULTILINE)
_SECAO_SAUDACAO = re.compile(r"^## Saudação(?: e encerramento)?$", re.MULTILINE)

# Memória por contato: o modelo recebe as mensagens dos atendimentos anteriores e não teria como saber que o atendimento é outro.
# Texto aprovado pelo João em 22/12.
AVISO_ATENDIMENTO_NOVO = (
    "Esta é a primeira mensagem de um atendimento novo. As mensagens anteriores são de outros atendimentos deste contato. "
    "Cumprimente de novo, usando a saudação."
)


def acrescentar_linha(prompt: str, linha: str) -> str:
    """Põe `linha` logo depois da data e hora atuais."""
    return _LINHA_DATA_HORA.sub(lambda m: f"{m.group(0)}\n{linha}", prompt, count=1)


def tem_saudacao(prompt: str) -> bool:
    """O agente tem saudação nas instruções? Sem ela (versão antiga ou só encerramento), o aviso não teria o que mandar usar."""
    return _SECAO_SAUDACAO.search(prompt) is not None
