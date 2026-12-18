import type { EventoDominio } from '../../../../compartilhado/domain/evento';

export const EVENTO_ALERTA_BASE = 'agente.alerta_base';

export type MotivoAlertaBase = 'REVISAO_NOVA' | 'BASE_ARQUIVADA';

/**
 * Uma base vinculada ao rascunho do agente mudou (revisão nova) ou foi arquivada. Vai ao navegador por SSE
 * (`agente.alerta_base`): a tela avisa que o agente precisa de novo teste e publicação. Emitido depois do commit.
 */
export function eventoAlertaBase(d: { tenantId: string; agenteId: string; baseId: string; motivo: MotivoAlertaBase }): EventoDominio {
  return { nome: EVENTO_ALERTA_BASE, tenantId: d.tenantId, dados: { agenteId: d.agenteId, baseId: d.baseId, motivo: d.motivo } };
}
