/**
 * Consulta de teste de uma base (`POST /v1/consultar-base` do motor, contrato/README.md seção 1.1): uma pergunta, uma revisão, sem agente.
 * Tipos em camelCase; o adaptador HTTP converte de e para o snake_case do contrato. A pergunta, a resposta e o texto dos trechos
 * NUNCA vão a log, auditoria nem banco: só ids e números.
 */

/** Códigos de falha da consulta (o motor devolve um deles; falha do painel com o motor vira `erro_interno` ou `tempo_esgotado`). */
export type CodigoFalhaConsulta = 'embedding_indisponivel' | 'erro_provedor' | 'tempo_esgotado' | 'erro_interno';

export type TipoTrechoConsulta = 'documento' | 'link' | 'faq';
export type FaixaTrecho = 'alta' | 'media' | 'baixa';

export interface EntradaConsultaBase {
  tenantId: string;
  baseId: string;
  /** `knowledge_bases.revisao_atual_id`: o motor consulta com o modelo de embedding DELA. */
  revisaoId: string;
  /** Texto digitado pelo gestor (1 a 500). Nunca vai a log. */
  pergunta: string;
  /** `null` só no modo demonstração. */
  provedorId: string | null;
  provedorTipo: 'openai' | 'demonstracao';
  modelo: string;
  esforco: string | null;
  temperatura: number | null;
  limiteTokensResposta: number;
  tempoLimiteS: number;
}

export interface TrechoConsultado {
  itemId: string | null;
  tipo: TipoTrechoConsulta;
  nome: string;
  /** Texto original do trecho (sem marcadores). Nunca vai a log. */
  texto: string;
  /** 0 a 1. */
  similaridade: number;
  faixa: FaixaTrecho;
  /** `false` = abaixo do corte do modelo de embedding: não foi ao modelo de resposta. */
  usado: boolean;
}

export interface ConsumoConsulta {
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  chamadasModelo: number;
  duracaoMs: number;
}

/** Saída do motor, já em camelCase. */
export interface SaidaMotorConsultaBase {
  status: 'ok' | 'falha';
  encontrou: boolean;
  resposta: string;
  trechos: TrechoConsultado[];
  modeloEmbedding: string | null;
  consumo: ConsumoConsulta;
  codigoFalha: CodigoFalhaConsulta | null;
  demonstracao: boolean;
}

export interface SaidaConsultaBase extends SaidaMotorConsultaBase {
  requestId: string;
}

/** Prazo único da consulta inteira, em segundos (o contrato aceita até 30). */
export const TEMPO_LIMITE_CONSULTA_S = 30;
