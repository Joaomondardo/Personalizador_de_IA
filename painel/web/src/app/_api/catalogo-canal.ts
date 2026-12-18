// Catalogo do canal (equipes, atendentes e etiquetas do Uppchannel) para configurar as acoes do agente.
// GET /channel/{teams,agents,tags} (conta cliente gestora). So le; nunca grava no canal.
import { http } from './agentes-http';

export interface ItemCatalogo {
  id: string;
  nome: string;
}

export type RecursoCanal = 'teams' | 'agents' | 'tags';

export const catalogoCanalApi = {
  listar: (recurso: RecursoCanal, sinal?: AbortSignal) => http.get<{ itens: ItemCatalogo[] }>(`/channel/${recurso}`, sinal),
};

export interface PainelCrm {
  id: string;
  nome: string;
  etapas: ItemCatalogo[];
  motivosPerda: ItemCatalogo[];
}

/** Paineis do CRM do Uppchannel (conta cliente gestora). Falha do canal: 503 `CRM_INDISPONIVEL`. So le. */
export const catalogoCrmApi = {
  paineis: (sinal?: AbortSignal) => http.get<{ itens: ItemCatalogo[] }>('/channel/crm/panels', sinal),
  painel: (id: string, sinal?: AbortSignal) => http.get<PainelCrm>(`/channel/crm/panels/${encodeURIComponent(id)}`, sinal),
};
