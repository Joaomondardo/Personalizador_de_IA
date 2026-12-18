"""Casos COMPARTILHADOS da máscara de telefone (SEC-R3): lê `contrato/casos-mascara-telefone.json`, o mesmo arquivo que o painel lê.
Mais os testes específicos do motor (chave não-string, teto por item, dígitos Unicode, falha fechada de `detalhes`)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from conftest import Cenario, MotorDeTeste
from motor.domain.detalhes import MAX_CARACTERES_ITEM_DETALHES, limitar_detalhes
from motor.domain.telefone import MARCA_TELEFONE as M
from motor.domain.telefone import eh_chave_de_telefone, limpeza_de_telefone
from motor.domain.tipos import ChamadaFerramenta, TrechoUsado

ARQUIVO = Path(__file__).resolve().parents[2] / "contrato" / "casos-mascara-telefone.json"
DADOS = json.loads(ARQUIVO.read_text(encoding="utf-8"))
CASOS = DADOS["casos"]


def _compacto(v: Any) -> str:
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def test_arquivo_compartilhado_tem_o_formato_documentado() -> None:
    assert DADOS["versao"] == 1 and CASOS and DADOS["chaves"]
    ids = [c["id"] for c in CASOS]
    assert len(ids) == len(set(ids)), "ids únicos"
    for c in CASOS:
        assert c["tipo"] in {"texto", "valor", "corte"}
        assert "esperado" in c or "nao_contem" in c
        if c.get("limitacao"):
            assert c["esperado"] == c["entrada"], "limitação: a saída é igual à entrada"


@pytest.mark.parametrize("caso", [c for c in CASOS if c["tipo"] in ("texto", "valor")], ids=lambda c: c["id"])
def test_casos_de_texto_e_valor(caso: dict[str, Any]) -> None:
    limpeza = limpeza_de_telefone(caso["telefone_contato"])
    saida = limpeza.texto(caso["entrada"]) if caso["tipo"] == "texto" else limpeza.valor(caso["entrada"])
    if "esperado" in caso:
        if caso["tipo"] == "valor" and isinstance(caso["esperado"], str) and caso["esperado"][:1] in "{[" and isinstance(saida, str):
            assert json.loads(saida) == json.loads(caso["esperado"])
        else:
            assert saida == caso["esperado"]
    serializado = saida if isinstance(saida, str) else _compacto(saida)
    for proibido in caso.get("nao_contem", []):
        assert proibido not in serializado


@pytest.mark.parametrize("caso", [c for c in CASOS if c["tipo"] == "corte"], ids=lambda c: c["id"])
def test_telefone_em_cada_posicao_do_corte(caso: dict[str, Any]) -> None:
    entrada = caso["entrada"]
    for pos in entrada["posicoes"]:
        texto = "a" * pos + entrada["texto_telefone"] + "b" * entrada["deslocamento_final"]
        detalhes = limitar_detalhes(
            [ChamadaFerramenta(nome="f", argumentos={"q": texto}, resultado=texto)],
            [TrechoUsado(fonte="doc", texto=texto)],
            caso["telefone_contato"],
        )
        saidas = [detalhes.trechos[0].texto, detalhes.ferramentas[0].resultado, _compacto(detalhes.ferramentas[0].argumentos)]
        for s in saidas:
            assert len(s) <= MAX_CARACTERES_ITEM_DETALHES + 40  # argumentos viram JSON de objeto quando cortados
            for proibido in caso["nao_contem"]:
                assert proibido not in s, f"posição {pos}"


@pytest.mark.parametrize("item", DADOS["chaves"], ids=lambda c: f"{c['entrada']}={c['esperado']}")
def test_chaves_compartilhadas(item: dict[str, Any]) -> None:
    assert eh_chave_de_telefone(item["entrada"]) is item["esperado"]


# ---------- específicos do motor ----------


def test_chave_nao_string_e_checada_e_mascarada() -> None:
    limpeza = limpeza_de_telefone("+5548999990000")
    saida = limpeza.valor({48999990000: "x", 7: "ok", "n": {5548999990000: 1}})
    texto = _compacto(saida)
    assert "99999" not in texto and "ok" in texto


def test_chave_de_dict_nao_string_com_nome_de_telefone_some() -> None:
    class Chave:
        def __str__(self) -> str:
            return "phone"

    assert limpeza_de_telefone("+5548999990000").valor({Chave(): "x", "a": 1}) == {"a": 1}


def test_teto_de_caracteres_por_string_limita_o_processamento() -> None:
    limpeza = limpeza_de_telefone("+5548999990000")
    saida = limpeza.texto("48 99999-0000 " + "z" * 2_500_000)
    assert saida.startswith(M) and len(saida) < 2_000_000 + len(M)  # processa no máximo 2.000.000 de caracteres de entrada


def test_digitos_unicode_preservam_o_resto_do_texto() -> None:
    limpeza = limpeza_de_telefone("+5548999990000")
    assert limpeza.texto("código ٣ e ٤٨ ٩٩٩٩٩-٠٠٠٠ fim") == f"código ٣ e {M} fim"


def test_execucao_segue_ok_com_detalhes_vazios_quando_limitar_detalhes_lanca(
    motor: MotorDeTeste, cenario: Cenario, corpo: Any, monkeypatch: pytest.MonkeyPatch
) -> None:
    def explode(*_a: Any, **_k: Any) -> Any:
        raise RuntimeError("conteudo-sensivel-48999990000")

    monkeypatch.setattr("motor.application.executar_agente.limitar_detalhes", explode)
    saida = motor.ok(corpo(cenario.snapshot("teste"), "Qual é o horário de atendimento da loja?"))
    assert saida["status"] == "ok" and saida["resposta"]
    assert saida["detalhes"] == {"ferramentas": [], "trechos": []}
