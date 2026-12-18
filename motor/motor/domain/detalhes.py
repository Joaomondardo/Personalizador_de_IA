"""Limites de `detalhes` na saída (contrato/README.md): o painel recusa corpo de resposta acima de 2.000.000 caracteres.

Os mesmos limites que o painel aplica ao gravar o rastro (painel/api/.../atendimento/domain/rastro.ts): as PRIMEIRAS 30 ferramentas
e os PRIMEIROS 30 trechos; argumentos/resultado de ferramenta (serializados) e texto de trecho cortados em 8.000 caracteres.

Ordem (SEC-R3): primeiro o motor mascara o telefone do contato (domain/telefone.py) em argumentos, resultado, trechos, `fonte` e `nome` da ferramenta; só depois corta,
sem partir o marcador `[telefone removido]`. Cada item cortado leva `cortado = True`. Nunca registra conteúdo.
"""

from __future__ import annotations

import json
from typing import Any, Iterable

from .telefone import LimpezaTelefone, cortar_sem_partir_marca, limpeza_de_telefone, serializar_json
from .tipos import ChamadaFerramenta, Detalhes, TrechoUsado

MAX_FERRAMENTAS_DETALHES = 30
MAX_TRECHOS_DETALHES = 30
MAX_CARACTERES_ITEM_DETALHES = 8000


_PROFUNDIDADE_SEGURA = 64  # acima disso o valor sai como TEXTO (json.dumps e o serializador da resposta recursam)


def _mais_fundo_que(valor: Any, limite: int) -> bool:
    pilha = [(valor, 0)]
    while pilha:
        v, p = pilha.pop()
        if isinstance(v, dict):
            filhos: Iterable[Any] = v.values()
        elif isinstance(v, (list, tuple)):
            filhos = v
        else:
            continue
        if p >= limite:
            return True
        pilha.extend((f, p + 1) for f in filhos)
    return False


def _cortar_valor(valor: Any) -> tuple[Any, bool]:
    """Dentro do limite fica como veio; acima, vira o texto serializado (como `JSON.stringify` do painel) cortado em 8.000.
    Estrutura funda demais (> 64 níveis) sai sempre como texto, serializado sem recursão."""
    if isinstance(valor, str):
        serializado = valor
    elif _mais_fundo_que(valor, _PROFUNDIDADE_SEGURA):
        serializado = serializar_json(valor, MAX_CARACTERES_ITEM_DETALHES + 1)
        if len(serializado) <= MAX_CARACTERES_ITEM_DETALHES:
            return serializado, False
    else:
        serializado = json.dumps(valor, ensure_ascii=False, separators=(",", ":"), default=str)
    if len(serializado) <= MAX_CARACTERES_ITEM_DETALHES:
        return valor, False
    return cortar_sem_partir_marca(serializado, MAX_CARACTERES_ITEM_DETALHES), True


def _cortar_texto(texto: str) -> tuple[str, bool]:
    return cortar_sem_partir_marca(texto, MAX_CARACTERES_ITEM_DETALHES), len(texto) > MAX_CARACTERES_ITEM_DETALHES


def _juntar_limpezas(limpezas: list[LimpezaTelefone]) -> LimpezaTelefone:
    """Aplica as limpezas em sequência (o telefone do atendimento e os que o gateway devolveu em `consultar_contato`)."""
    if len(limpezas) == 1:
        return limpezas[0]

    def texto(t: str) -> str:
        for limpeza in limpezas:
            t = limpeza.texto(t)
        return t

    def valor(v: Any) -> Any:
        for limpeza in limpezas:
            v = limpeza.valor(v)
        return v

    return LimpezaTelefone(texto=texto, valor=valor)


def limitar_detalhes(
    ferramentas: Iterable[ChamadaFerramenta],
    trechos: Iterable[TrechoUsado],
    telefone_contato: str | None = None,
    telefones_extras: Iterable[str] = (),
) -> Detalhes:
    # Telefone de `consultar_contato` vem em texto livre (`telefone: ...`), sem a chave que a máscara remove: mascara-se também pelo valor.
    limpeza: LimpezaTelefone = _juntar_limpezas([limpeza_de_telefone(telefone_contato), *(limpeza_de_telefone(t) for t in telefones_extras)])
    saida_ferramentas: list[ChamadaFerramenta] = []
    for f in list(ferramentas)[:MAX_FERRAMENTAS_DETALHES]:
        argumentos, cortou_argumentos = _cortar_valor(limpeza.valor(f.argumentos))
        resultado, cortou_resultado = _cortar_valor(limpeza.valor(f.resultado))
        nome, cortou_nome = _cortar_texto(limpeza.texto(f.nome))
        saida_ferramentas.append(
            ChamadaFerramenta(nome=nome, argumentos=argumentos, resultado=resultado, cortado=cortou_argumentos or cortou_resultado or cortou_nome)
        )
    saida_trechos: list[TrechoUsado] = []
    for t in list(trechos)[:MAX_TRECHOS_DETALHES]:
        texto, cortou_texto = _cortar_texto(limpeza.texto(t.texto))
        fonte, cortou_fonte = _cortar_texto(limpeza.texto(t.fonte))
        saida_trechos.append(TrechoUsado(fonte=fonte, texto=texto, cortado=cortou_texto or cortou_fonte))
    return Detalhes(ferramentas=saida_ferramentas, trechos=saida_trechos)
