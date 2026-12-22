"""Preço diferente em conversa aberta (decisão do João, 21/12).

A conversa aberta usa a versão publicada ATUAL a partir da próxima mensagem. Quando o histórico mostra outro valor para o MESMO produto,
serviço e condição, quem decide avisar é o modelo, guiado pela instrução fixa do prompt. Não há registro de ofertas.

Estes testes NÃO chamam modelo pago e por isso NÃO provam a decisão do modelo. Provam o que o motor garante em cada um dos cinco casos:
o modelo recebe o prompt da versão atual (com o valor de agora e a instrução) e o histórico da conversa (com o valor de antes, quando houve).
"""

from __future__ import annotations

import uuid
from typing import Any, Callable

import pytest
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage

from conftest import Cenario, MotorDeTeste
from modelos_falsos import FabricaFalsa

Corpo = Callable[..., dict[str, Any]]
CriarMotor = Callable[..., MotorDeTeste]

INSTRUCAO = "Preço atualizado: se nesta conversa você já informou um valor"  # começo da instrução fixa do compilador (texto fictício aqui)


def _prompt(tabela: str) -> str:
    return f"Você é um agente de teste.\n{INSTRUCAO} [...]\nTabela de preços:\n{tabela}"


def _sistema(mensagens: list[BaseMessage]) -> str:
    return "\n".join(str(m.content) for m in mensagens if isinstance(m, SystemMessage))


def _ja_dito(mensagens: list[BaseMessage]) -> list[str]:
    return [str(m.content) for m in mensagens if isinstance(m, AIMessage) and m.content]


# (caso, tabela da versão 1, resposta do agente na versão 1, tabela da versão 2, pergunta seguinte, valor antigo no histórico?)
CASOS = [
    ("preco_mudou", "Plano Básico, à vista: R$ 100", "O Plano Básico, à vista, sai por R$ 100.", "Plano Básico, à vista: R$ 120", "Quero fechar o Plano Básico à vista.", True),
    ("preco_igual", "Plano Básico, à vista: R$ 100", "O Plano Básico, à vista, sai por R$ 100.", "Plano Básico, à vista: R$ 100", "Quero fechar o Plano Básico à vista.", True),
    ("produto_diferente", "Plano Básico, à vista: R$ 100\nPlano Pro, à vista: R$ 300", "O Plano Básico, à vista, sai por R$ 100.", "Plano Básico, à vista: R$ 100\nPlano Pro, à vista: R$ 320", "E o Plano Pro?", True),
    ("condicao_diferente", "Plano Básico, à vista: R$ 100\nPlano Básico, em 12 vezes: R$ 130", "O Plano Básico, à vista, sai por R$ 100.", "Plano Básico, à vista: R$ 100\nPlano Básico, em 12 vezes: R$ 140", "E em 12 vezes?", True),
    ("sem_preco_anterior", "Plano Básico, à vista: R$ 100", "Olá! Como posso ajudar?", "Plano Básico, à vista: R$ 120", "Quanto custa o Plano Básico à vista?", False),
]


@pytest.mark.parametrize("caso,tabela1,resposta1,tabela2,pergunta2,houve_valor", CASOS, ids=[c[0] for c in CASOS])
def test_a_proxima_mensagem_usa_a_versao_atual_e_o_modelo_ve_o_valor_de_antes(
    criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo, caso: str, tabela1: str, resposta1: str, tabela2: str, pergunta2: str, houve_valor: bool
) -> None:
    respostas = iter([resposta1, "resposta da versão atual"])
    fabrica = FabricaFalsa(lambda mensagens, resultados: next(respostas))
    motor = criar_motor(fabricas={"demonstracao": fabrica})
    versao1 = cenario.snapshot("producao", prompt=_prompt(tabela1))
    versao2 = cenario.snapshot("producao", prompt=_prompt(tabela2))
    conversa = f"preco-{uuid.uuid4().hex}"

    motor.ok(corpo(versao1, "Quanto custa?", modo="producao", conversa_id=conversa))
    saida = motor.ok(corpo(versao2, pergunta2, modo="producao", conversa_id=conversa))
    assert saida["status"] == "ok"

    vistas: list[BaseMessage] = fabrica.registro["vistas"][-1]
    sistema = _sistema(vistas)
    # A versão atual vale a partir desta mensagem: o prompt é o da versão 2, inteiro, e nada da versão 1 sobra nele.
    assert tabela2 in sistema and INSTRUCAO in sistema
    if tabela1 != tabela2:
        assert tabela1 not in sistema
    # O histórico chega ao modelo: é nele que o valor de antes aparece (ou não aparece, quando o agente ainda não tinha dito valor).
    assert _ja_dito(vistas) == [resposta1]
    assert ("R$ 100" in " ".join(_ja_dito(vistas))) is houve_valor
    assert [str(m.content) for m in vistas if isinstance(m, HumanMessage)][-1].endswith(pergunta2)


def test_nao_ha_registro_de_ofertas_o_motor_so_guarda_a_conversa(criar_motor: CriarMotor, cenario: Cenario, corpo: Corpo) -> None:
    """Outra conversa do mesmo agente não enxerga o valor dito antes: o que existe é a memória da conversa, não uma tabela de ofertas."""
    respostas = iter(["O Plano Básico, à vista, sai por R$ 100.", "resposta"])
    fabrica = FabricaFalsa(lambda mensagens, resultados: next(respostas))
    motor = criar_motor(fabricas={"demonstracao": fabrica})
    versao1 = cenario.snapshot("producao", prompt=_prompt("Plano Básico, à vista: R$ 100"))
    versao2 = cenario.snapshot("producao", prompt=_prompt("Plano Básico, à vista: R$ 120"))
    motor.ok(corpo(versao1, "Quanto custa?", modo="producao", conversa_id=f"a-{uuid.uuid4().hex}"))
    motor.ok(corpo(versao2, "Quanto custa?", modo="producao", conversa_id=f"b-{uuid.uuid4().hex}"))
    assert _ja_dito(fabrica.registro["vistas"][-1]) == []
