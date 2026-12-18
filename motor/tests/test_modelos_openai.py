"""Temperatura chega ao ChatOpenAI só quando há valor e não há esforço de raciocínio."""

from typing import Any

import pytest

from motor.infrastructure.modelos_openai import FabricaModelosOpenAI


def _criar(**kw: Any) -> Any:
    base = {"modelo": "gpt-4.1", "esforco": None, "temperatura": None, "chave": "sk-teste", "tempo_limite_s": 30}
    base.update(kw)
    return FabricaModelosOpenAI().criar_conversa(**base)


def _temp(modelo: Any) -> Any:
    return getattr(modelo, "temperature", None)


def test_temperatura_e_repassada_sem_esforco() -> None:
    assert _temp(_criar(temperatura=0.3)) == 0.3
    assert _temp(_criar(temperatura=0.0)) == 0.0


def test_sem_valor_nao_envia_temperatura() -> None:
    assert _temp(_criar()) is None


@pytest.mark.parametrize("esforco", ["low", "medium", "high"])
def test_com_esforco_nunca_envia_temperatura(esforco: str) -> None:
    assert _temp(_criar(modelo="gpt-5-mini", esforco=esforco, temperatura=0.7)) is None
