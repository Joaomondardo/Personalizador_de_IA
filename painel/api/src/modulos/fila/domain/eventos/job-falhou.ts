import type { EventoDominio } from '../../../../compartilhado/domain/evento';

export const EVENTO_JOB_FALHOU = 'fila.job_falhou';

/** Job esgotou as tentativas (ou falhou de forma permanente). A auditoria escuta. */
export function eventoJobFalhou(d: { tenantId: string; jobId: string; tipo: string; tentativas: number; erro: string; payloadResidual?: Record<string, unknown> }): EventoDominio {
  return { nome: EVENTO_JOB_FALHOU, tenantId: d.tenantId, dados: { jobId: d.jobId, tipo: d.tipo, tentativas: d.tentativas, erro: d.erro, ...(d.payloadResidual ? { payloadResidual: d.payloadResidual } : {}) } };
}
