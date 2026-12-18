// Provedores de IA: uma tela, duas familias de rota. `empresa` = /tenant/providers (conta cliente), `global` = /providers (conta Upp).
// A escolha e so conveniencia; quem autoriza e a API.
import { api } from '@/lib/api';

export type Esforco = 'low' | 'medium' | 'high';
export type EscopoProvedor = 'empresa' | 'global';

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
  /** Os 4 ultimos caracteres. Nunca vem para provedor da Upp visto pela empresa. */
  credencialFinal: string | null;
  urlPrecos: string;
  /** So na visao da empresa. */
  origem?: 'EMPRESA' | 'UPP';
  editavel?: boolean;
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

const base = (e: EscopoProvedor) => (e === 'empresa' ? '/tenant/providers' : '/providers');

export const provedoresApi = {
  listar: (e: EscopoProvedor, sinal?: AbortSignal) => api.get<{ itens: ProvedorAdmin[] }>(base(e), { sinal }),
  criar: (e: EscopoProvedor, corpo: { nome: string; tipo: 'openai'; credencial: string; modelos: ModeloEntrada[]; urlPrecos?: string }) => api.post<ProvedorAdmin>(base(e), corpo),
  atualizar: (e: EscopoProvedor, id: string, corpo: { nome?: string; credencial?: string; ativo?: boolean; modelos?: ModeloEntrada[]; urlPrecos?: string }) =>
    api.patch<ProvedorAdmin>(`${base(e)}/${id}`, corpo),
  remover: (e: EscopoProvedor, id: string) => api.delete<unknown>(`${base(e)}/${id}`),
};
