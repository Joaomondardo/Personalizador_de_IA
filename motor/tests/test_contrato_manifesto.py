"""Contrato painel x motor: o manifesto que o painel compila (contrato/manifesto-exemplo.json) é aceito pelo motor.

O arquivo é gerado e mantido pelo teste do painel (compilador de prompt); se o formato mudar lá, este teste
mostra se o motor ainda entende.
"""

from __future__ import annotations

import json
from pathlib import Path

from motor.domain.tipos import Manifesto

FIXTURE = Path(__file__).resolve().parents[2] / "contrato" / "manifesto-exemplo.json"


def test_manifesto_do_painel_passa_pelo_motor() -> None:
    dados = json.loads(FIXTURE.read_text(encoding="utf-8"))
    assert dados["prompt"].strip()
    # Formatação (segundo modelo): o manifesto novo traz o bloco e o limite de tokens da resposta; o motor aceita e ignora por enquanto.
    formatacao = dados["execucao"]["formatacao"]
    assert formatacao["modelo"] and formatacao["instrucoes"].strip()
    assert set(formatacao) == {"modelo", "esforco", "temperatura", "instrucoes"}
    assert "limite_tokens_resposta" in dados["execucao"]

    manifesto = Manifesto.de_dict(dados["execucao"])

    assert manifesto.provedor_tipo == "openai"
    assert manifesto.modelo == "gpt-5-mini"
    assert manifesto.fuso == "America/Sao_Paulo"
    assert manifesto.tempo_limite_s == 60.0
    assert manifesto.habilidades == ("consultar_base", "consultar_contato")
    assert manifesto.revisoes_base == ("rev-a", "rev-b")
    # As regras protegidas vêm antes de qualquer texto do cliente.
    prompt = dados["prompt"]
    assert prompt.index("# REGRAS PROTEGIDAS") < prompt.index("<<<TEXTO_DO_CLIENTE")
