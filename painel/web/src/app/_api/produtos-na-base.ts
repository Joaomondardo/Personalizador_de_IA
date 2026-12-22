// Produtos e serviços na base de conhecimento (DEV-363, docs/especificacoes/dev-363-produtos-na-base.md, seção 5).
import { api } from '@/lib/api';

/** Id do card que recebe o texto de produtos (fixo no catálogo). */
export const CARD_DOS_PRODUTOS = 'produtos-servicos';

/** `ORIGEM`: vale o texto do cadastro. `COPIADO`: há uma cópia na base e os dois textos ficam congelados. `CORTADO`: vale só a base. */
export type ProdutosNaBase =
  | { estado: 'ORIGEM'; origemPreservada: true }
  | { estado: 'COPIADO' | 'CORTADO'; baseId: string; itemLogicoId: string; numeroRevisaoDaCopia: number; copiadoEm: string; origemPreservada: true };

export interface SituacaoVinculoCorte {
  vinculada: boolean;
  numeroRevisao: number | null;
}

export interface PreviaCorte {
  pronto: boolean;
  /** Vai de volta em `cortar`: se algo mudou depois da prévia, a API recusa. */
  assinatura: string;
  bloqueios: Array<{ codigo: string; agenteId?: string; agenteNome?: string; orientacao: string }>;
  avisos: Array<{ codigo: string; agenteId: string; agenteNome: string; orientacao: string }>;
  agentes: Array<{ agenteId: string; nome: string; status: string; publicada: SituacaoVinculoCorte; rascunho: SituacaoVinculoCorte }>;
}

export interface ResultadoCopia {
  acao: 'criada' | 'atualizada' | 'nenhuma' | 'sem_texto';
}

const rota = (empresaId: string) => `/tenants/${empresaId}/produtos-na-base`;

export const produtosNaBaseApi = {
  /** Conta cliente: o estado da própria empresa. */
  atual: (sinal?: AbortSignal) => api.get<ProdutosNaBase>(rota('atual'), { sinal }),
  // Só a Upp:
  obter: (empresaId: string, sinal?: AbortSignal) => api.get<ProdutosNaBase>(rota(empresaId), { sinal }),
  previaCorte: (empresaId: string, sinal?: AbortSignal) => api.get<PreviaCorte>(`${rota(empresaId)}/previa-corte`, { sinal }),
  copiar: (empresaId: string) => api.post<ResultadoCopia>(`${rota(empresaId)}/copiar`),
  cortar: (empresaId: string, assinatura: string) => api.post<unknown>(`${rota(empresaId)}/cortar`, { assinatura }),
  reverter: (empresaId: string) => api.post<unknown>(`${rota(empresaId)}/reverter`),
  descartar: (empresaId: string) => api.post<unknown>(`${rota(empresaId)}/descartar`),
};
