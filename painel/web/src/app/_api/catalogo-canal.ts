// Catalogo do canal (equipes, atendentes e etiquetas do Uppchannel) para configurar as acoes do agente.
// GET /channel/{teams,agents,tags} (conta cliente gestora). So le; nunca grava no canal.
import { http } from './agentes-http';

export interface ItemCatalogo {
  id: string;
  nome: string;
}

export type RecursoCanal = 'teams' | 'agents' | 'tags';

const raizDe = (tenantId?: string) => `${tenantId ? `/tenants/${encodeURIComponent(tenantId)}` : ''}/channel`;

/** Com `tenantId`, a Upp nas listas de uma empresa. */
export const catalogoCanalApiDe = (tenantId?: string) => ({
  listar: (recurso: RecursoCanal, sinal?: AbortSignal) => http.get<{ itens: ItemCatalogo[] }>(`${raizDe(tenantId)}/${recurso}`, sinal),
});
export const catalogoCanalApi = catalogoCanalApiDe();

export interface PainelCrm {
  id: string;
  nome: string;
  etapas: ItemCatalogo[];
  motivosPerda: ItemCatalogo[];
}

/** Paineis do CRM do Uppchannel (conta cliente gestora). Falha do canal: 503 `CRM_INDISPONIVEL`. So le. */
export const catalogoCrmApiDe = (tenantId?: string) => ({
  paineis: (sinal?: AbortSignal) => http.get<{ itens: ItemCatalogo[] }>(`${raizDe(tenantId)}/crm/panels`, sinal),
  painel: (id: string, sinal?: AbortSignal) => http.get<PainelCrm>(`${raizDe(tenantId)}/crm/panels/${encodeURIComponent(id)}`, sinal),
});
export const catalogoCrmApi = catalogoCrmApiDe();
