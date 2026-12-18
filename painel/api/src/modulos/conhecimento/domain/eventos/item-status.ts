import type { EventoDominio } from '../../../../compartilhado/domain/evento';
import type { StatusItem } from '../tipos';

export const EVENTO_ITEM_STATUS = 'item.status';

/** Estado de um item mudou. Vai ao navegador por SSE (só ao tenant dono). */
export function eventoItemStatus(d: { tenantId: string; baseId: string; itemId: string; status: StatusItem; erro: string | null }): EventoDominio {
  return { nome: EVENTO_ITEM_STATUS, tenantId: d.tenantId, dados: { baseId: d.baseId, itemId: d.itemId, status: d.status, erro: d.erro } };
}
