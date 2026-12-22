"""Texto dos números do atendimento para o modelo (contrato, seção 3.8).

Como na leitura dos agentes: `null` vira "não disponível", nunca zero, e os nomes são dado do cliente, nunca ordem.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from ..domain.dados_externos import delimitar
from .atividade_agentes import LIMITE_LINHAS, NAO_DISPONIVEL, NOMES_PERIODO, _data, _inteiro, _nome, _objeto

INDICADORES_AGORA = {"abertos": "abertos", "esperando": "esperando atendente", "parados": "parados", "nao_lidas": "mensagens não lidas"}
INDICADORES_PERIODO = {"recebidos": "recebidos", "concluidos": "concluídos", "concluidos_so_robo": "concluídos só pelo robô"}
TEMPOS = {
    "tempo_medio_atendimento_s": ("tempo médio de atendimento", "medidos_tempo_atendimento"),
    "tempo_medio_primeira_resposta_s": ("tempo médio até a primeira resposta", "medidos_primeira_resposta"),
}
LISTAS = {
    "por_equipe": "POR EQUIPE",
    "por_canal": "POR CANAL",
    "por_atendente": "POR ATENDENTE (ordem alfabética, não é ranking)",
    "por_origem": "POR ORIGEM",
    "por_tipo": "POR TIPO",
}
LIMITE_AVISO = 300


def _textos(valor: Any) -> list[str]:
    return [" ".join(v.split())[:LIMITE_AVISO] for v in valor if isinstance(v, str) and v.strip()] if isinstance(valor, list) else []


def _instante(valor: Any, fuso: Any) -> str:
    try:
        return datetime.fromisoformat(str(valor).replace("Z", "+00:00")).astimezone(ZoneInfo(str(fuso))).strftime("%d/%m/%Y às %H:%M")
    except (ValueError, KeyError, OSError):
        return "hora desconhecida"


def _duracao(segundos: int) -> str:
    if segundos < 60:
        return f"{segundos} s"
    minutos = segundos // 60
    return f"{minutos} min" if minutos < 60 else f"{minutos // 60} h {minutos % 60} min"


def _colunas(numeros: dict[str, Any], indicadores: dict[str, str]) -> str:
    colunas = []
    for chave, rotulo in indicadores.items():
        valor = _inteiro(numeros.get(chave))
        colunas.append(f"{rotulo}: {NAO_DISPONIVEL if valor is None else valor}")
    for chave, (rotulo, medidos) in TEMPOS.items() if indicadores is INDICADORES_PERIODO else ():
        valor = _inteiro(numeros.get(chave))
        colunas.append(f"{rotulo}: {NAO_DISPONIVEL if valor is None else f'{_duracao(valor)} (medido em {_inteiro(numeros.get(medidos)) or 0} atendimentos)'}")
    return " | ".join(colunas)


def _linhas(parte: dict[str, Any], indicadores: dict[str, str]) -> list[str]:
    total = parte.get("total")
    if not isinstance(total, dict):
        return [f"TOTAL | {NAO_DISPONIVEL}"]
    linhas = [f"TOTAL | {_colunas(total, indicadores)}"]
    for chave, titulo in LISTAS.items():
        itens = parte.get(chave)
        if isinstance(itens, list) and itens:
            linhas.append(titulo)
            linhas += [f"- {_nome(i.get('nome')) or 'sem nome'} | {_colunas(i, indicadores)}" for i in map(_objeto, itens[:LIMITE_LINHAS])]
    if parte.get("listas_cortadas") is True:
        linhas.append("Alguma lista foi cortada: o TOTAL conta todos.")
    return linhas


def _linhas_do_periodo(titulo: str, periodo: dict[str, Any], fuso: Any) -> list[str]:
    # O nome só vale para o período pedido: o anterior tem o mesmo nome e outras datas.
    nome = NOMES_PERIODO.get(str(periodo.get("nome"))) if titulo == "PERÍODO" else None
    cabeca = f"{titulo}: {_data(periodo.get('inicio'))} a {_data(periodo.get('fim'))}{f' ({nome})' if nome else ''}, lido em {_instante(periodo.get('coletado_em'), fuso)}"
    return [cabeca + (", ainda não terminou" if periodo.get("em_andamento") is True else ""), *_linhas(periodo, INDICADORES_PERIODO)]


def texto_sem_coleta(dados: dict[str, Any]) -> str | None:
    """O que dizer enquanto a primeira leitura não acontece."""
    avisos = _textos(dados.get("avisos")) if dados.get("situacao") == "sem_coleta" else []
    return " ".join(avisos) or None


def texto_do_atendimento(dados: dict[str, Any]) -> str | None:
    """Um único bloco de dado externo com os números; `None` se `dados` não veio no formato do contrato."""
    agora, periodo, fuso = _objeto(dados.get("agora")), _objeto(dados.get("periodo")), dados.get("fuso")
    if dados.get("situacao") != "ok" or not (agora or periodo):
        return None
    linhas = ["DEMONSTRAÇÃO: atendimentos fictícios."] if dados.get("demonstracao") is True else []
    linhas += [f"AVISO: {a}" for a in _textos(dados.get("avisos"))]
    linhas += [f"AGORA (lido em {_instante(agora.get('coletado_em'), fuso)})", *_linhas(agora, INDICADORES_AGORA)] if agora else [f"AGORA: {NAO_DISPONIVEL}"]
    linhas += _linhas_do_periodo("PERÍODO", periodo, fuso) if periodo else [f"PERÍODO: {NAO_DISPONIVEL}"]
    anterior = _objeto(dados.get("periodo_anterior"))
    if anterior:
        linhas += _linhas_do_periodo("PERÍODO ANTERIOR", anterior, fuso)
    faltantes = dados.get("equipes_nao_encontradas")
    nomes = [n for n in map(_nome, faltantes) if n] if isinstance(faltantes, list) else []
    if nomes:
        linhas.append(f"EQUIPES ESCOLHIDAS PELA EMPRESA E NÃO ENCONTRADAS: {', '.join(nomes)}")
    indisponiveis = _objeto(dados.get("indisponiveis"))
    faltam, resposta = _textos(indisponiveis.get("indicadores")), indisponiveis.get("resposta")
    if faltam and isinstance(resposta, str):
        linhas.append(f"O UPPCHANNEL NÃO ENTREGA: {', '.join(faltam)}. Se perguntarem, responda: {resposta}")
    return delimitar("\n".join(linhas))
