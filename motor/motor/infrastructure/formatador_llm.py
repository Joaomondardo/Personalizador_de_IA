"""Formatador por segundo modelo: MESMO provedor e MESMA credencial do agente, outro modelo (desenho, seção 2 e 3).

Entrada mínima (instruções do cliente e resposta do agente, nunca prompt, histórico, contato nem ferramentas), saída em esquema
estrito, sem nova tentativa do SDK e sem ferramentas. Quem chama aplica o prazo e valida a saída.
"""

from __future__ import annotations

from typing import Any, Literal

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel

from ..application.portas import FabricaModelos, ResultadoFormatador
from ..domain.formatacao import (
    MAX_TOKENS_FORMATADOR,
    MAX_TOKENS_FORMATADOR_RACIOCINIO,
    MOTIVO_ERRO_PROVEDOR,
    MOTIVO_SAIDA_TRUNCADA,
    PREFIXO_SAIDA_INVALIDA,
    ErroFormatacao,
    montar_pedido,
)
from .mensagens import resposta_cortada_por_limite, uso_da_mensagem


class MensagemFormatada(BaseModel):
    tipo: Literal["texto"]
    texto: str


class SaidaFormatador(BaseModel):
    mensagens: list[MensagemFormatada]


class FormatadorLlm:
    def formatar(
        self,
        *,
        resposta: str,
        instrucoes: str,
        fabrica: FabricaModelos,
        chave: str | None,
        modelo: str,
        esforco: str | None,
        temperatura: float | None,
        prazo_s: float,
    ) -> ResultadoFormatador:
        conversa = fabrica.criar_conversa(
            modelo=modelo,
            esforco=esforco,
            temperatura=temperatura,
            chave=chave,
            tempo_limite_s=prazo_s,
            maximo_tokens=MAX_TOKENS_FORMATADOR_RACIOCINIO if esforco else MAX_TOKENS_FORMATADOR,
            timeout_s=prazo_s,
            tentativas_extras=0,
        )
        sistema, usuario = montar_pedido(resposta, instrucoes)
        mensagens = [SystemMessage(content=sistema), HumanMessage(content=usuario)]
        try:
            bruto: Any = conversa.with_structured_output(SaidaFormatador, include_raw=True).invoke(mensagens)
        except Exception:
            # Só o código: a exceção original pode trazer texto da conversa.
            raise ErroFormatacao(MOTIVO_ERRO_PROVEDOR) from None

        raw = bruto.get("raw") if isinstance(bruto, dict) else None
        entrada, saida = uso_da_mensagem(raw) if raw is not None else (0, 0)
        uso = {"tokens_entrada": entrada, "tokens_saida": saida, "chamou_modelo": True}
        if raw is not None and resposta_cortada_por_limite(raw):
            raise ErroFormatacao(MOTIVO_SAIDA_TRUNCADA, **uso)
        parsed = bruto.get("parsed") if isinstance(bruto, dict) else None
        if not isinstance(parsed, SaidaFormatador):
            raise ErroFormatacao(PREFIXO_SAIDA_INVALIDA + "esquema", **uso)
        return ResultadoFormatador(
            mensagens=[{"tipo": m.tipo, "texto": m.texto} for m in parsed.mensagens], tokens_entrada=entrada, tokens_saida=saida, chamou_modelo=True
        )
