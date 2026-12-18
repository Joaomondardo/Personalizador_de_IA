"""Raiz de composição: liga as implementações de infraestrutura às portas da aplicação."""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Callable, Mapping

from fastapi import FastAPI

from .application.consultar_base import ConsultarBase
from .application.executar_agente import ExecutarAgente
from .application.portas import FabricaModelos, FormatadorMensagens, GatewayAcoes, RegistroExecucoes, ResponderBase
from .application.resolucao_modelo import TIPO_DEMONSTRACAO, ResolvedorModelo
from .application.retencao import LimpezaMemoria
from .application.travas import TravasPorConversa
from .infrastructure.agente_langchain import ExecutorAgenteLangChain
from .infrastructure.configuracao import Configuracao
from .infrastructure.cripto import DecifradorAesGcm
from .infrastructure.embeddings import CatalogoEmbeddingsPadrao
from .domain.tipos import MOTOR_DEMONSTRACAO
from .infrastructure.formatador_demonstracao import FormatadorDemonstracao
from .infrastructure.formatador_llm import FormatadorLlm
from .infrastructure.limpeza_periodica import LimpezaPeriodica
from .infrastructure.gateway_http import GatewayAcoesHttp
from .infrastructure.logs import RegistroExecucoesJson, configurar_logs
from .infrastructure.memoria import criar_memoria
from .infrastructure.modelo_demonstracao import FabricaModelosDemonstracao
from .infrastructure.modelos_openai import TIPO_OPENAI, FabricaModelosOpenAI
from .infrastructure.responder_base_demonstracao import ResponderBaseDemonstracao
from .infrastructure.responder_base_llm import ResponderBaseLlm
from .infrastructure.repositorios import (
    RepositorioAtividadePostgres,
    RepositorioConhecimentoPostgres,
    RepositorioProvedorPostgres,
    RepositorioSnapshotPostgres,
    criar_pool_leitura,
)
from .presentation.api import criar_api

VARIAVEIS_DE_RASTREIO = ("LANGSMITH_TRACING", "LANGCHAIN_TRACING_V2", "LANGSMITH_TRACING_V2")


def desligar_rastreio_externo() -> None:
    """Impede o envio de mensagens e prompts a serviços de rastreio do LangChain (spec 6.8)."""
    for nome in VARIAVEIS_DE_RASTREIO:
        os.environ[nome] = "false"


def fabricas_padrao() -> dict[str, FabricaModelos]:
    """Uma fábrica por tipo de provedor. Novo provedor homologado entra aqui (spec 5.3)."""
    return {TIPO_OPENAI: FabricaModelosOpenAI(), TIPO_DEMONSTRACAO: FabricaModelosDemonstracao()}


@dataclass
class Motor:
    api: FastAPI
    caso_de_uso: ExecutarAgente
    resolvedor: ResolvedorModelo
    fechar: Callable[[], None]
    # Só existe com memória no Postgres. A varredura periódica só roda se `montar_motor(iniciar_limpeza=True)`.
    limpeza: LimpezaMemoria | None = None


def montar_motor(
    config: Configuracao,
    *,
    fabricas: Mapping[str, FabricaModelos] | None = None,
    gateway: GatewayAcoes | None = None,
    registro: RegistroExecucoes | None = None,
    formatador: FormatadorMensagens | None = None,
    responder_base: ResponderBase | None = None,
    prazo_formatador_s: float | None = None,
    iniciar_limpeza: bool = False,
) -> Motor:
    """Monta o serviço. Os parâmetros opcionais existem para os testes trocarem modelo, gateway e log.

    `iniciar_limpeza`: liga a limpeza periódica da memória (retenção). Só `__main__` liga, em produção; os testes
    nunca, para não apagarem a memória de um banco compartilhado.
    """
    desligar_rastreio_externo()
    configurar_logs()

    pool = criar_pool_leitura(config.database_url)
    memoria = criar_memoria(config.memoria, config.database_url)
    gateway_http = None
    if gateway is None:
        gateway_http = GatewayAcoesHttp(config.gateway_url, config.gateway_token)
        gateway = gateway_http

    travas = TravasPorConversa()
    atividade = None
    limpeza = None
    if memoria.pool is not None:
        atividade = RepositorioAtividadePostgres(memoria.pool)
        atividade.criar_tabela()
        limpeza = LimpezaMemoria(atividade=atividade, memoria=memoria.checkpointer, travas=travas)

    resolvedor = ResolvedorModelo(
        modo_motor=config.modo,
        provedores=RepositorioProvedorPostgres(pool),
        decifrador=DecifradorAesGcm(config.chave_credenciais),
        fabricas=fabricas if fabricas is not None else fabricas_padrao(),
    )
    conhecimento = RepositorioConhecimentoPostgres(pool)
    embeddings = CatalogoEmbeddingsPadrao()
    registro_execucoes = registro or RegistroExecucoesJson()
    caso_de_uso = ExecutarAgente(
        modo_motor=config.modo,
        snapshots=RepositorioSnapshotPostgres(pool),
        resolvedor=resolvedor,
        conhecimento=conhecimento,
        embeddings=embeddings,
        gateway=gateway,
        executor=ExecutorAgenteLangChain(memoria.checkpointer),
        travas=travas,
        atividade=atividade,
        memoria=memoria.checkpointer,
        registro=registro_execucoes,
        # Strategy por modo do motor: o determinístico (sem rede) na demonstração, o segundo modelo no modo normal.
        formatador=formatador or (FormatadorDemonstracao() if config.modo == MOTOR_DEMONSTRACAO else FormatadorLlm()),
        **({"prazo_formatador_s": prazo_formatador_s} if prazo_formatador_s is not None else {}),
    )
    consulta_base = ConsultarBase(
        modo_motor=config.modo,
        resolvedor=resolvedor,
        conhecimento=conhecimento,
        embeddings=embeddings,
        # Mesma escolha por modo do formatador: o determinístico (sem rede) na demonstração, o modelo de linguagem no modo normal.
        responder=responder_base or (ResponderBaseDemonstracao() if config.modo == MOTOR_DEMONSTRACAO else ResponderBaseLlm()),
        registro=registro_execucoes,
    )
    api = criar_api(caso_de_uso=caso_de_uso, consulta_base=consulta_base, token_servico=config.token_servico, modo_motor=config.modo)

    periodica = LimpezaPeriodica(limpeza.varrer) if iniciar_limpeza and limpeza is not None else None
    if periodica is not None:
        periodica.iniciar()

    def fechar() -> None:
        if periodica is not None:
            periodica.parar()
        if gateway_http is not None:
            gateway_http.fechar()
        memoria.fechar()
        pool.close()

    return Motor(api=api, caso_de_uso=caso_de_uso, resolvedor=resolvedor, fechar=fechar, limpeza=limpeza)
