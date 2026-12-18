"""Resposta da consulta de teste da base por modelo de linguagem: uma chamada, sem ferramentas, sem memória e sem nova tentativa do SDK.

Mesma fábrica, mesmo provedor e mesma credencial do agente (a chave vem do cadastro, nunca da requisição).
"""

from __future__ import annotations

from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from ..application.portas import PedidoResposta, ResultadoResposta
from ..domain.erros import ErroRespostaBase
from .mensagens import resposta_cortada_por_limite, texto_da_mensagem, uso_da_mensagem


class ResponderBaseLlm:
    def responder(self, pedido: PedidoResposta) -> ResultadoResposta:
        conversa = pedido.fabrica.criar_conversa(
            modelo=pedido.modelo,
            esforco=pedido.esforco,
            temperatura=pedido.temperatura,
            chave=pedido.chave,
            tempo_limite_s=pedido.prazo_s,
            limite_tokens=pedido.limite_tokens,
            timeout_s=pedido.prazo_s,
            tentativas_extras=0,
        )
        try:
            resposta: Any = conversa.invoke([SystemMessage(content=pedido.sistema), HumanMessage(content=pedido.usuario)])
        except Exception:
            # Só o código: a exceção original pode trazer texto da pergunta ou dos trechos.
            raise ErroRespostaBase("erro_modelo") from None
        entrada, saida = uso_da_mensagem(resposta)
        texto = texto_da_mensagem(resposta)
        if not texto.strip():
            motivo = "saida_truncada" if resposta_cortada_por_limite(resposta) else "resposta_vazia"
            raise ErroRespostaBase(motivo, tokens_entrada=entrada, tokens_saida=saida)
        return ResultadoResposta(texto=texto, tokens_entrada=entrada, tokens_saida=saida, chamou_modelo=True)
