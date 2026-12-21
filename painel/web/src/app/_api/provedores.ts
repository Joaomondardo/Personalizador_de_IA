// Provedores de IA: catalogo global da Upp (/providers, so MASTER). O provedor proprio da empresa saiu da v2.
import { api } from '@/lib/api';
import type { TabelaFaixas } from './faixas';

export type Esforco = 'low' | 'medium' | 'high';
export type CustoModelo = 'baixo' | 'medio' | 'alto';

export interface ModeloProvedor {
  id: string;
  nome: string;
  raciocinio: boolean;
  esforcos: Esforco[];
  formatacao: boolean;
  oferecer?: boolean;
  bomPara?: string;
  custo?: CustoModelo | null;
}

export interface ProvedorAdmin {
  id: string;
  nome: string;
  tipo: string;
  ativo: boolean;
  modelos: ModeloProvedor[];
  /** Tabela das 3 faixas do Modelo de IA. `null` = sem faixas. */
  faixas: TabelaFaixas | null;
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
  /** Oferecido ao cliente como cartao de escolha do modelo. */
  oferecer?: boolean;
  bomPara?: string;
  custo?: CustoModelo | null;
}

export const ROTULO_CUSTO_MODELO: Record<CustoModelo, string> = { baixo: 'Custo baixo', medio: 'Custo médio', alto: 'Custo alto' };
export const ROTULO_ESFORCO: Record<Esforco, string> = { low: 'Baixo', medium: 'Médio', high: 'Alto' };


export const provedoresApi = {
  listar: (sinal?: AbortSignal) => api.get<{ itens: ProvedorAdmin[] }>('/providers', { sinal }),
  criar: (corpo: { nome: string; tipo: 'openai'; credencial: string; modelos: ModeloEntrada[]; faixas?: TabelaFaixas | null; urlPrecos?: string }) => api.post<ProvedorAdmin>('/providers', corpo),
  atualizar: (id: string, corpo: { nome?: string; credencial?: string; ativo?: boolean; modelos?: ModeloEntrada[]; faixas?: TabelaFaixas | null; urlPrecos?: string }) =>
    api.patch<ProvedorAdmin>(`/providers/${id}`, corpo),
  remover: (id: string) => api.delete<unknown>(`/providers/${id}`),
};
