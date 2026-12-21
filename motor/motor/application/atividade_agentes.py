"""Texto dos números dos agentes de IA para o modelo (contrato, seção 3.7).

O painel manda `null` no que não foi medido: aqui vira "não disponível", nunca zero. Os nomes dos agentes são dado do cliente, nunca ordem.
"""

from __future__ import annotations

import re
from typing import Any

from ..domain.dados_externos import delimitar

LIMITE_NOME = 60
LIMITE_LINHAS = 30
INDICADORES = {
    "conversas_atendidas": "conversas atendidas",
    "transferencias": "transferências",
    "conclusoes": "atendimentos concluídos",
    "problemas": "problemas",
    "cards_criados": "cards criados no CRM",
    "tokens_ia": "tokens de IA",
}
INDICADORES_DA_FONTE = {
    "rastro": ("conversas_atendidas", "problemas"),
    "acoes": ("transferencias", "conclusoes", "cards_criados"),
    "consumo": ("tokens_ia",),
}
NOMES_PERIODO = {"hoje": "hoje", "ontem": "ontem", "ultimos_7_dias": "últimos 7 dias completos", "mes_atual": "mês atual"}
MOTIVOS = {
    "falha_na_leitura": "a leitura falhou agora",
    "nenhum_agente_publicado": "nenhum agente estava publicado neste período",
    "em_andamento": "o período ainda não terminou",
}
NAO_DISPONIVEL = "não disponível"


def _objeto(valor: Any) -> dict[str, Any]:
    return valor if isinstance(valor, dict) else {}


def _inteiro(valor: Any) -> int | None:
    return valor if isinstance(valor, int) and not isinstance(valor, bool) and valor >= 0 else None


def _nome(valor: Any) -> str:
    """Nome numa linha só e sem `|`: não pode parecer outra linha nem outra coluna."""
    return " ".join(str(valor).replace("|", " ").split())[:LIMITE_NOME] if isinstance(valor, str) else ""


def _data(valor: Any) -> str:
    partes = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", valor) if isinstance(valor, str) else None
    return f"{partes[3]}/{partes[2]}/{partes[1]}" if partes else "data desconhecida"


def _colunas(numeros: dict[str, Any]) -> str:
    colunas = []
    for chave, rotulo in INDICADORES.items():
        valor = _inteiro(numeros.get(chave))
        colunas.append(f"{rotulo}: {NAO_DISPONIVEL if valor is None else valor}")
    return " | ".join(colunas)


def _linhas_das_fontes(fontes: dict[str, Any]) -> list[str]:
    linhas = []
    for fonte, chaves in INDICADORES_DA_FONTE.items():
        estado = _objeto(fontes.get(fonte))
        if estado.get("estado") == "completo":
            continue
        parcial = estado.get("estado") == "parcial"
        motivo = estado.get("motivo")
        if motivo in ("guarda", "fora_da_guarda"):
            texto = f"{'só desde' if parcial else 'só há registros desde'} {_data(estado.get('dados_desde'))}: os registros anteriores já foram apagados"
        else:
            texto = MOTIVOS.get(str(motivo), "motivo não informado")
        linhas.append(f"{'PARCIAL' if parcial else 'NÃO DISPONÍVEL'}: {', '.join(INDICADORES[c] for c in chaves)} ({texto})")
    return linhas


def _linhas_do_periodo(titulo: str, periodo: dict[str, Any]) -> list[str]:
    nome = NOMES_PERIODO.get(str(periodo.get("nome")))
    datas = f"{_data(periodo.get('inicio'))} a {_data(periodo.get('fim'))}"
    # O nome só vale para o período pedido: o anterior tem o mesmo nome e outras datas.
    linhas = [f"{titulo}: {datas}{f' ({nome})' if nome and titulo == 'PERÍODO' else ''}", *_linhas_das_fontes(_objeto(periodo.get("fontes")))]
    linhas.append(f"TOTAL | {_colunas(_objeto(periodo.get('total')))}")
    agentes = periodo.get("agentes")
    if isinstance(agentes, list) and agentes:
        linhas.append("POR AGENTE")
        for agente in map(_objeto, agentes[:LIMITE_LINHAS]):
            situacao = "ainda não estava publicado neste período" if agente.get("situacao") == "nao_publicado_no_periodo" else _colunas(agente)
            linhas.append(f"- {_nome(agente.get('nome')) or 'agente sem nome'} | {situacao}")
    omitidos = _inteiro(periodo.get("agentes_omitidos"))
    if omitidos:
        linhas.append(f"{omitidos} agentes com menos conversas não aparecem na lista, mas estão no TOTAL.")
    return linhas


def texto_dos_numeros(dados: dict[str, Any]) -> str | None:
    """Um único bloco de dado externo com os números; `None` se `dados` não veio no formato do contrato."""
    periodo = _objeto(dados.get("periodo"))
    if dados.get("situacao") != "ok" or not isinstance(periodo.get("total"), dict):
        return None
    linhas = ["DEMONSTRAÇÃO: números de conversas simuladas."] if dados.get("demonstracao") is True else []
    linhas += _linhas_do_periodo("PERÍODO", periodo)
    anterior = _objeto(dados.get("periodo_anterior"))
    if isinstance(anterior.get("total"), dict):
        linhas += _linhas_do_periodo("PERÍODO ANTERIOR", anterior)
    faltantes = dados.get("agentes_nao_encontrados")
    nomes = [n for n in map(_nome, faltantes) if n] if isinstance(faltantes, list) else []
    if nomes:
        linhas.append(f"AGENTES PEDIDOS E NÃO ENCONTRADOS: {', '.join(nomes)}")
    gestores = _inteiro(dados.get("gestores_fora_da_conta"))
    if gestores:
        linhas.append(f"Gestores não entram na conta: {gestores}")
    return delimitar("\n".join(linhas))
