"""Dados atuais da empresa no prompt (pendência P3, `contrato/README.md`, "Dados da empresa no prompt").

O `prompt_compilado` é estático e não leva o cadastro da empresa: leva dois marcadores, em posições fixas, e o painel manda o texto
já formatado a cada execução. A regra de montagem do texto (rótulos, ordem, campo vazio, neutralização) fica só no painel; aqui só
se troca. Só as posições fixas do compilador contam: fora delas nada é trocado.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

MARCADOR_DADOS_EMPRESA = "{{DADOS_EMPRESA_ATUAIS}}"
MARCADOR_PUBLICO_ALVO = "{{PUBLICO_ALVO_ATUAL}}"

# Única posição que vale: título do compilador + marcador. Título forjado pelo cliente é escapado (`\#`) pelo painel, então texto do
# cliente nunca forma estas posições; um marcador solto nunca é trocado.
SECAO_DADOS_EMPRESA = "## Dados da empresa\n" + MARCADOR_DADOS_EMPRESA
BLOCO_PUBLICO_ALVO = "# AUDIÊNCIA (A)\n\n" + MARCADOR_PUBLICO_ALVO

# Padrão do contrato para `empresa` ausente ou público-alvo vazio. O texto é o mesmo do painel (`SEM_PUBLICO_ALVO` no compilador).
PUBLICO_ALVO_SEM_DADOS = "Contatos que procuram a empresa pelo canal de atendimento."

_PADRAO = re.compile(f"({re.escape(SECAO_DADOS_EMPRESA)})(\n\n)?|({re.escape(BLOCO_PUBLICO_ALVO)})")


@dataclass(frozen=True)
class DadosEmpresa:
    """Texto já formatado pelo painel. Nunca vai a log (`repr` oculto). `fuso` (Frente H): fuso IANA da empresa, já conferido."""

    dados: str = field(repr=False)
    publico_alvo: str = field(repr=False)
    fuso: str | None = None


def fuso_da_execucao(empresa: DadosEmpresa | None, fuso_do_manifesto: str) -> str:
    """Fuso da data e hora atuais: o da empresa quando o painel o manda (Frente H); senão o do manifesto (agentes e painéis antigos)."""
    return (empresa.fuso if empresa else None) or fuso_do_manifesto


def injetar_dados_empresa(prompt: str, empresa: DadosEmpresa | None) -> str:
    """Troca os marcadores pelos dados atuais da empresa, numa passada só (o texto trocado não é reexaminado).

    `dados` vazio tira a seção inteira (como o compilador a omitia sem dados). Sem `empresa` na entrada vale "sem dados".
    """
    dados = empresa.dados.strip() if empresa else ""
    publico = (empresa.publico_alvo.strip() if empresa else "") or PUBLICO_ALVO_SEM_DADOS

    def trocar(m: re.Match[str]) -> str:
        if m.group(3) is not None:
            return "# AUDIÊNCIA (A)\n\n" + publico
        if not dados:
            return ""
        return "## Dados da empresa\n" + dados + (m.group(2) or "")

    return _PADRAO.sub(trocar, prompt)
