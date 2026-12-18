// Provedores de IA: catalogo global da Upp (/providers, so MASTER). O provedor proprio da empresa saiu da v2.
import { api } from '@/lib/api';

export type Esforco = 'low' | 'medium' | 'high';

export interface ModeloProvedor {
  id: string;
  nome: string;
  raciocinio: boolean;
  esforcos: Esforco[];
  formatacao: boolean;
}

export interface ProvedorAdmin {
  id: string;
  nome: string;
  tipo: string;
  ativo: boolean;
  modelos: ModeloProvedor[];
  temChave: boolean;
  /** Os 4 ultimos caracteres. */
  credencialFinal: string | null;
  urlPrecos: string;
  emUso?: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ModeloEntrada {
  id: string;
  nome: string;
  esforcos: Esforco[];
}

export const ROTULO_ESFORCO: Record<Esforco, string> = { low: 'Baixo', medium: 'Médio', high: 'Alto' };


export const provedoresApi = {
  listar: (sinal?: AbortSignal) => api.get<{ itens: ProvedorAdmin[] }>('/providers', { sinal }),
  criar: (corpo: { nome: string; tipo: 'openai'; credencial: string; modelos: ModeloEntrada[]; urlPrecos?: string }) => api.post<ProvedorAdmin>('/providers', corpo),
  atualizar: (id: string, corpo: { nome?: string; credencial?: string; ativo?: boolean; modelos?: ModeloEntrada[]; urlPrecos?: string }) =>
    api.patch<ProvedorAdmin>(`/providers/${id}`, corpo),
  remover: (id: string) => api.delete<unknown>(`/providers/${id}`),
};
