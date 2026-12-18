"""Limites de `detalhes` (contrato/README.md): os mesmos do rastro do painel, para o corpo da resposta nunca passar do teto."""

from __future__ import annotations

import json
from dataclasses import asdict

from motor.domain.detalhes import (
    MAX_CARACTERES_ITEM_DETALHES,
    MAX_FERRAMENTAS_DETALHES,
    MAX_TRECHOS_DETALHES,
    limitar_detalhes,
)
from motor.domain.tipos import ChamadaFerramenta, Detalhes, TrechoUsado


def _chamada(i: int, resultado: str = '{"ok": true}', argumentos: dict | None = None) -> ChamadaFerramenta:
    return ChamadaFerramenta(nome=f"ferramenta_{i}", argumentos=argumentos if argumentos is not None else {"i": i}, resultado=resultado)


def test_limites_iguais_aos_do_rastro_do_painel() -> None:
    assert (MAX_FERRAMENTAS_DETALHES, MAX_TRECHOS_DETALHES, MAX_CARACTERES_ITEM_DETALHES) == (30, 30, 8000)


def test_31_ou_mais_ferramentas_e_trechos_ficam_os_30_primeiros() -> None:
    detalhes = limitar_detalhes([_chamada(i) for i in range(45)], [TrechoUsado(fonte=f"doc{i}", texto="t") for i in range(31)])
    assert len(detalhes.ferramentas) == 30
    assert [f.nome for f in detalhes.ferramentas] == [f"ferramenta_{i}" for i in range(30)], "o painel guarda as primeiras"
    assert len(detalhes.trechos) == 30
    assert detalhes.trechos[0].fonte == "doc0" and detalhes.trechos[-1].fonte == "doc29"


def test_resultado_gigante_e_cortado_em_8000() -> None:
    gigante = json.dumps({"itens": ["x" * 100] * 2000})
    detalhes = limitar_detalhes([_chamada(0, resultado=gigante)], [])
    resultado = detalhes.ferramentas[0].resultado
    assert len(gigante) > 8000 and len(resultado) == 8000
    assert resultado == gigante[:8000]
    assert detalhes.ferramentas[0].argumentos == {"i": 0}, "o que cabe fica como veio"


def test_argumentos_gigantes_viram_texto_serializado_cortado() -> None:
    argumentos = {"pergunta": "ç" * 9000}
    detalhes = limitar_detalhes([_chamada(0, argumentos=argumentos)], [])
    cortado = detalhes.ferramentas[0].argumentos
    assert isinstance(cortado, str) and len(cortado) == 8000
    assert cortado == json.dumps(argumentos, ensure_ascii=False, separators=(",", ":"))[:8000], "mesma serialização do painel"


def test_trecho_gigante_e_cortado_em_8000() -> None:
    texto = "a" * 20_000
    detalhes = limitar_detalhes([], [TrechoUsado(fonte="manual.pdf", texto=texto)])
    assert detalhes.trechos == [TrechoUsado(fonte="manual.pdf", texto="a" * 8000, cortado=True)]


def test_caso_pequeno_fica_inalterado() -> None:
    ferramentas = [_chamada(i, resultado="r" * 8000, argumentos={"a": "b"}) for i in range(30)]
    trechos = [TrechoUsado(fonte=f"doc{i}", texto="t" * 8000) for i in range(30)]
    detalhes = limitar_detalhes(ferramentas, trechos)
    assert detalhes == Detalhes(ferramentas=ferramentas, trechos=trechos)
    assert limitar_detalhes([], []) == Detalhes()


def test_pior_caso_cabe_bem_abaixo_do_teto_do_painel() -> None:
    """30 ferramentas com argumentos e resultado no limite e 30 trechos no limite: longe dos 2.000.000 caracteres do painel."""
    ferramentas = [_chamada(i, resultado="r" * 50_000, argumentos={"a": "b" * 50_000}) for i in range(100)]
    trechos = [TrechoUsado(fonte="f", texto="t" * 50_000) for _ in range(100)]
    corpo = json.dumps(asdict(limitar_detalhes(ferramentas, trechos)), ensure_ascii=False)
    assert len(corpo) < 800_000


# ---------- SEC-R3: máscara do telefone ANTES do corte + sinal `cortado` ----------

TEL = "+5548999990000"


def test_telefone_na_fronteira_do_corte_nao_escapa() -> None:
    texto = "a" * 7995 + " 48 99999-0000 e mais texto"
    detalhes = limitar_detalhes([_chamada(0, resultado=texto)], [TrechoUsado(fonte="f", texto=texto)], TEL)
    for saida in (detalhes.ferramentas[0].resultado, detalhes.trechos[0].texto):
        assert "9999" not in saida and "0000" not in saida
        assert len(saida) <= MAX_CARACTERES_ITEM_DETALHES
        assert "[telefone" not in saida or saida.endswith("[telefone removido]") or "[telefone removido]" in saida
    assert detalhes.ferramentas[0].cortado and detalhes.trechos[0].cortado


def test_marcador_nunca_e_partido_pelo_corte() -> None:
    texto = "a" * 7995 + "48999990000" + "b" * 50
    saida = limitar_detalhes([], [TrechoUsado(fonte="f", texto=texto)], TEL).trechos[0]
    assert saida.texto == "a" * 7995 and saida.cortado, "o marcador (19 caracteres) não cabe: some inteiro, nunca pela metade"


def test_json_cortado_perde_a_chave_de_telefone_antes_do_corte() -> None:
    corpo = json.dumps({"telefone_comercial": "48 3333-4444", "itens": ["x" * 100] * 200}, ensure_ascii=False)
    saida = limitar_detalhes([_chamada(0, resultado=corpo)], [], TEL).ferramentas[0]
    assert "telefone_comercial" not in saida.resultado and "3333-4444" not in saida.resultado
    assert saida.cortado and len(saida.resultado) == 8000


def test_argumentos_mascarados_e_nao_cortados() -> None:
    saida = limitar_detalhes([_chamada(0, argumentos={"q": "meu fone 48 99999-0000", "telefone": "1"})], [], TEL).ferramentas[0]
    assert saida.argumentos == {"q": "meu fone [telefone removido]"} and not saida.cortado


def test_cortado_so_quando_corta() -> None:
    assert not limitar_detalhes([_chamada(0, resultado="r" * 8000)], [TrechoUsado(fonte="f", texto="t" * 8000)], TEL).trechos[0].cortado
    assert limitar_detalhes([_chamada(0, argumentos={"a": "b" * 9000})], [], TEL).ferramentas[0].cortado


def test_json_de_saida_so_traz_cortado_quando_true() -> None:
    from motor.presentation.esquemas import saida_para_json
    from motor.domain.tipos import Consumo, SaidaExecucao

    detalhes = limitar_detalhes(
        [_chamada(0), _chamada(1, resultado="r" * 9000)], [TrechoUsado(fonte="a", texto="t"), TrechoUsado(fonte="b", texto="t" * 9000)], TEL
    )
    saida = SaidaExecucao("ok", "", [], [], Consumo("m", 0, 0, 0, 0), None, False, detalhes)
    dados = saida_para_json(saida)["detalhes"]
    assert ["cortado" in f for f in dados["ferramentas"]] == [False, True]
    assert ["cortado" in t for t in dados["trechos"]] == [False, True]
    assert dados["ferramentas"][1]["cortado"] is True


# ---------- fonte e nome mascarados; estrutura funda ----------


def test_fonte_e_nome_da_ferramenta_sao_mascarados() -> None:
    f = ChamadaFerramenta(nome="buscar_48999990000", argumentos={}, resultado="ok")
    t = TrechoUsado(fonte="faq-+55 48 99999-0000.pdf", texto="x")
    d = limitar_detalhes([f], [t], "+5548999990000")
    assert d.ferramentas[0].nome == "buscar_[telefone removido]"
    assert d.trechos[0].fonte == "faq-[telefone removido].pdf"


def test_fonte_e_nome_gigantes_sao_cortados_e_marcados() -> None:
    marca = "[telefone removido]"
    f = ChamadaFerramenta(nome="n" * 7995 + "48999990000", argumentos={}, resultado="ok")
    t = TrechoUsado(fonte="f" * 7995 + "48999990000", texto="x")
    d = limitar_detalhes([f], [t], "48999990000")
    assert d.ferramentas[0].cortado and d.trechos[0].cortado
    assert len(d.ferramentas[0].nome) <= 8000 and len(d.trechos[0].fonte) <= 8000
    assert marca[1:] not in d.ferramentas[0].nome and "99990000" not in d.trechos[0].fonte


def test_valor_muito_fundo_sai_como_texto_sem_recursao() -> None:
    fundo: object = {"telefone": "x", "t": "48999990000"}
    for _ in range(5000):
        fundo = {"a": fundo}
    d = limitar_detalhes([ChamadaFerramenta(nome="f", argumentos=fundo, resultado='{"a":' * 5000 + "1" + "}" * 5000)], [], "48999990000")
    assert isinstance(d.ferramentas[0].argumentos, str)
    assert "99990000" not in d.ferramentas[0].argumentos and "telefone" not in d.ferramentas[0].argumentos
    assert len(d.ferramentas[0].resultado) <= 8000
