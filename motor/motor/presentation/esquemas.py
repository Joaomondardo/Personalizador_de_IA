"""Formato HTTP de `POST /v1/executar` (contrato, seção 1) e conversão de/para os tipos de domínio."""

from __future__ import annotations

from dataclasses import asdict
from datetime import datetime
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from ..domain.consulta_base import EntradaConsultaBase, SaidaConsultaBase
from ..domain.dados_empresa import DadosEmpresa
from ..domain.datas import fuso_valido
from ..domain.tipos import Contato, EntradaExecucao, SaidaExecucao


class ContatoEntrada(BaseModel):
    nome: str = Field(max_length=500)
    telefone: str = Field(max_length=100)


class EmpresaEntrada(BaseModel):
    """Dados atuais da empresa, já formatados pelo painel (contrato, "Dados da empresa no prompt"). Nunca vão a log."""

    dados: str = Field(max_length=20_000, repr=False)
    publico_alvo: str = Field(max_length=5_000, repr=False)
    # Frente H: fuso IANA da empresa para a data e hora atuais. Opcional; desconhecido é ignorado (vale o do manifesto), nunca erro.
    fuso: str | None = Field(default=None, max_length=64)
    # SAU-4: nome da empresa na saudação e no encerramento. Opcional; ausente ou vazio vale o texto neutro.
    nome: str | None = Field(default=None, max_length=500, repr=False)


class CorpoExecutar(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tenant_id: UUID
    agente_id: UUID
    snapshot_id: UUID
    modo: Literal["producao", "teste"]
    conversa_id: str = Field(min_length=1, max_length=500)
    mensagem: str = Field(min_length=1, max_length=100_000)
    contato: ContatoEntrada
    # Id do contato no canal, para a memória por contato. Dado pessoal: nunca vai a log.
    contato_id: str | None = Field(default=None, max_length=500, repr=False)
    agora: datetime | None = None
    empresa: EmpresaEntrada | None = Field(default=None, repr=False)

    def para_dominio(self) -> EntradaExecucao:
        return EntradaExecucao(
            tenant_id=str(self.tenant_id),
            agente_id=str(self.agente_id),
            snapshot_id=str(self.snapshot_id),
            modo=self.modo,
            conversa_id=self.conversa_id,
            mensagem=self.mensagem,
            contato=Contato(nome=self.contato.nome, telefone=self.contato.telefone),
            contato_id=(self.contato_id or "").strip() or None,
            agora=self.agora,
            empresa=(
                DadosEmpresa(
                    dados=self.empresa.dados,
                    publico_alvo=self.empresa.publico_alvo,
                    fuso=self.empresa.fuso if fuso_valido(self.empresa.fuso) else None,
                    nome=self.empresa.nome,
                )
                if self.empresa
                else None
            ),
        )


def saida_para_json(saida: SaidaExecucao) -> dict[str, Any]:
    dados = asdict(saida)
    # `mensagens` só existe com a formatação aplicada; em qualquer outro caso o painel usa `resposta` (plano B).
    if saida.mensagens:
        dados["mensagens"] = [{"tipo": "texto", "texto": m} for m in saida.mensagens]
    else:
        dados.pop("mensagens", None)
    # `despedida` só existe nas ações de encerramento com sucesso; nas demais a chave nem aparece (formato de sempre).
    for acao in dados.get("acoes", []):
        if acao.get("despedida") is None:
            acao.pop("despedida", None)
        # Idem `despedida_enviada`: só aparece (true) no encerramento que falhou depois da despedida.
        if not acao.get("despedida_enviada"):
            acao.pop("despedida_enviada", None)
    # `cortado` é campo opcional: só aparece (true) no item cortado; item inteiro mantém o formato de sempre.
    for item in [*(dados.get("detalhes") or {}).get("ferramentas", []), *(dados.get("detalhes") or {}).get("trechos", [])]:
        if not item.get("cortado"):
            item.pop("cortado", None)
    if saida.consumo.formatacao is None:
        dados["consumo"].pop("formatacao", None)
    return dados


class CorpoConsultarBase(BaseModel):
    """`POST /v1/consultar-base` (contrato 1.1). Não existe campo de chave: a do provedor é obtida pelo motor, no cadastro."""

    model_config = ConfigDict(extra="ignore")

    tenant_id: UUID
    revisao_id: UUID
    # Texto digitado pelo gestor: nunca vai a log nem ao erro 422.
    pergunta: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)] = Field(repr=False)
    provedor_id: UUID | None = None
    provedor_tipo: str = Field(min_length=1, max_length=50)
    modelo: str = Field(min_length=1, max_length=200)
    esforco: str | None = Field(default=None, max_length=20)
    temperatura: float | None = Field(default=None, ge=0, le=2)
    limite_tokens_resposta: int = Field(default=400, ge=1, le=800)
    tempo_limite_s: float = Field(default=30, gt=0, le=30)

    def para_dominio(self) -> EntradaConsultaBase:
        return EntradaConsultaBase(
            tenant_id=str(self.tenant_id),
            revisao_id=str(self.revisao_id),
            pergunta=self.pergunta,
            provedor_id=None if self.provedor_id is None else str(self.provedor_id),
            provedor_tipo=self.provedor_tipo,
            modelo=self.modelo,
            esforco=(self.esforco or "").strip() or None,
            temperatura=self.temperatura,
            limite_tokens_resposta=self.limite_tokens_resposta,
            tempo_limite_s=self.tempo_limite_s,
        )


def saida_consulta_para_json(saida: SaidaConsultaBase) -> dict[str, Any]:
    return asdict(saida)
