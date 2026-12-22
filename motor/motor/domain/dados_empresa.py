"""Dados atuais da empresa no prompt (pendência P3, `contrato/README.md`, "Dados da empresa no prompt").

O `prompt_compilado` é estático e não leva o cadastro da empresa: leva dois marcadores, em posições fixas, e o painel manda o texto
já formatado a cada execução. O terceiro marcador, o nome da empresa, fica na saudação e no encerramento do agente (SAU-4). A regra de montagem do texto (rótulos, ordem, campo vazio, neutralização) fica só no painel; aqui só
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

# SAU-4: o nome da empresa na saudação e no encerramento. O marcador é o próprio texto neutro entre dois caracteres invisíveis (U+2063),
# que o painel tira de todo texto do cliente. Assim, um motor que não o conheça mostra o texto neutro, nunca um marcador cru.
_RESERVADO = "\u2063"
NOME_EMPRESA_NEUTRO = "nossa empresa"  # o mesmo texto do painel (`NOME_EMPRESA_NEUTRO` no compilador)
MARCADOR_NOME_EMPRESA = f"{_RESERVADO}{NOME_EMPRESA_NEUTRO}{_RESERVADO}"
# Só dentro da seção do compilador: do título até a próxima seção ou o próximo bloco (o painel escapa os dois no texto do cliente).
_SECAO_SAUDACAO = r"^## (?:Saudação e encerramento|Saudação|Encerramento)\n.*?(?=\n\n## |\n\n---\n\n|\Z)"
_SINAIS = str.maketrans({"<": "‹", ">": "›", "{": "(", "}": ")", _RESERVADO: None})

_PADRAO = re.compile(
    f"({re.escape(SECAO_DADOS_EMPRESA)})(\n\n)?|({re.escape(BLOCO_PUBLICO_ALVO)})|({_SECAO_SAUDACAO})", re.DOTALL | re.MULTILINE
)


@dataclass(frozen=True)
class DadosEmpresa:
    """Texto já formatado pelo painel. Nunca vai a log (`repr` oculto). `fuso` (Frente H): fuso IANA da empresa, já conferido.
    `nome` (SAU-4): nome da empresa na saudação e no encerramento; ausente = `NOME_EMPRESA_NEUTRO`."""

    dados: str = field(repr=False)
    publico_alvo: str = field(repr=False)
    fuso: str | None = None
    nome: str | None = field(default=None, repr=False)


def fuso_da_execucao(empresa: DadosEmpresa | None, fuso_do_manifesto: str) -> str:
    """Fuso da data e hora atuais: o da empresa quando o painel o manda (Frente H); senão o do manifesto (agentes e painéis antigos)."""
    return (empresa.fuso if empresa else None) or fuso_do_manifesto


def injetar_dados_empresa(prompt: str, empresa: DadosEmpresa | None) -> str:
    """Troca os marcadores pelos dados atuais da empresa, numa passada só (o texto trocado não é reexaminado).

    `dados` vazio tira a seção inteira (como o compilador a omitia sem dados). Sem `empresa` na entrada vale "sem dados".
    """
    dados = empresa.dados.strip() if empresa else ""
    publico = (empresa.publico_alvo.strip() if empresa else "") or PUBLICO_ALVO_SEM_DADOS
    # O painel já manda o nome limpo; aqui é garantia: uma linha só, sem os sinais que formam marcador ou delimitador.
    nome = " ".join(((empresa.nome if empresa else None) or "").translate(_SINAIS).split()) or NOME_EMPRESA_NEUTRO

    def trocar(m: re.Match[str]) -> str:
        if m.group(3) is not None:
            return "# AUDIÊNCIA (A)\n\n" + publico
        if m.group(4) is not None:
            return m.group(4).replace(MARCADOR_NOME_EMPRESA, nome)
        if not dados:
            return ""
        return "## Dados da empresa\n" + dados + (m.group(2) or "")

    return _PADRAO.sub(trocar, prompt)
