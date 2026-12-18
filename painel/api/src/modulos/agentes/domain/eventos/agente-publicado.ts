import type { EventoDominio } from '../../../../compartilhado/domain/evento';

export const EVENTO_AGENTE_PUBLICADO = 'agente.publicado';

/** Uma versão nova passou a atender. Interno (não vai ao navegador). Emitido depois do commit. */
export function eventoAgentePublicado(d: { tenantId: string; agenteId: string; versaoId: string; numero: number }): EventoDominio {
  return { nome: EVENTO_AGENTE_PUBLICADO, tenantId: d.tenantId, dados: { ...d } };
}
