import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
import type { StatusAgente } from './agente';
import type { ConfigAgente, ManifestoExecucao } from './config-agente';

/** Agente como está no banco (`agents`), com o rascunho já tipado. */
export interface AgenteRegistro {
  id: string;
  tenantId: string;
  profileId: string;
  nome: string;
  status: StatusAgente;
  rascunho: ConfigAgente;
  rascunhoHash: string;
  rascunhoAtualizadoEm: Date;
  rascunhoOrigemVersaoId: string | null;
  /** Identidade de comportamento do último teste válido (não o hash do texto compilado; o nome vem da coluna `teste_hash`). */
  testeHash: string | null;
  testeEm: Date | null;
  versaoPublicadaId: string | null;
  avisoBase: string | null;
  arquivadoEm: Date | null;
  canalTipo: string;
  /** Webhook por agente: endereço (uuid aleatório, único dado a proteger) e quando foi gerado. */
  webhookId: string | null;
  webhookGeradoEm: Date | null;
  criadoPorId: string;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface VersaoRegistro {
  id: string;
  agentId: string;
  tenantId: string;
  numero: number;
  /** `ConfigVersao`: config do agente, vínculos de base e meta congelados. */
  config: unknown;
  promptCompilado: string;
  execucao: ManifestoExecucao;
  hash: string;
  nota: string;
  origem: string;
  origemVersaoId: string | null;
  autorId: string;
  autorNome: string;
  criadoEm: Date;
}

export type MotivoRevisaoRascunho = 'CRIACAO' | 'DUPLICACAO' | 'EDICAO' | 'CONHECIMENTO' | 'RESTAURACAO';

export interface RevisaoRascunhoRegistro {
  id: string;
  /** Posição na sequência de revisões do agente, a partir de 1. */
  numero: number;
  motivo: string;
  restauradaVersaoId: string | null;
  autorId: string;
  autorNome: string;
  criadoEm: Date;
}

/** Tipos de canal do agente, definidos pela Upp ao gerar o webhook (`simulado` só em demonstração). */
export const TIPOS_CANAL = [CANAL_UPPCHANNEL_GRAVADO, 'simulado'] as const;
export type TipoCanalAgente = (typeof TIPOS_CANAL)[number];
