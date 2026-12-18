import type { EventoDominio } from '../../../../compartilhado/domain/evento';

export const EVENTO_SEQUENCIA_INTERROMPIDA = 'canais.sequencia_interrompida';

/** Uma parte da sequência falhou de vez: as seguintes não saem. Só ids e contagens, nunca texto. */
export function eventoSequenciaInterrompida(d: { tenantId: string; agenteId: string | null; indice: number; total: number; naoEnviadas: number }): EventoDominio {
  return { nome: EVENTO_SEQUENCIA_INTERROMPIDA, tenantId: d.tenantId, dados: { agenteId: d.agenteId, indice: d.indice, total: d.total, naoEnviadas: d.naoEnviadas } };
}
