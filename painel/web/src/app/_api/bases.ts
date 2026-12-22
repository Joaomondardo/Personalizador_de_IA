// Cliente das bases de conhecimento (GET/POST/PATCH /knowledge-bases...). Tipos espelham as respostas da API.
import { api } from '@/lib/api';
import { enviarArquivo } from '@/lib/upload';

export type TipoBase = 'DOCUMENTOS' | 'LINKS' | 'FAQ' | 'MISTA';
export type Disponibilidade = 'disponivel' | 'processando' | 'vazia' | 'arquivada';
export type TipoItem = 'DOCUMENTO' | 'LINK' | 'FAQ';
export type StatusItem = 'PROCESSANDO' | 'PRONTO' | 'ERRO';

export interface ResumoBase {
  id: string;
  nome: string;
  descricao: string;
  tipo: TipoBase;
  quantidadeItens: number;
  itensProntos: number;
  itensProcessando: number;
  itensComErro: number;
  tamanhoBytes: number;
  disponibilidade: Disponibilidade;
  numeroRevisao: number | null;
  revisaoAtualId: string | null;
  arquivada: boolean;
  arquivadaEm: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ItemBase {
  id: string;
  itemLogicoId: string;
  tipo: TipoItem;
  titulo: string;
  origem: string | null;
  pergunta: string | null;
  resposta: string | null;
  status: StatusItem;
  erro: string | null;
  tamanhoBytes: number | null;
  /** Card da base do agente (E3) a que o item pertence; `null`/ausente = item livre. */
  cardId?: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface DetalheBase extends ResumoBase {
  itens: ItemBase[];
}

export interface RevisaoBase {
  id: string;
  numero: number;
  resumo: string;
  autor: { nome: string | null };
  modeloEmbedding: string | null;
  quantidadeItens: number;
  atual: boolean;
  criadoEm: string;
}

export interface ConsultaBases {
  busca?: string;
  tipo?: TipoBase | 'TODOS';
  arquivadas?: boolean;
}

export const ROTULO_TIPO_BASE: Record<TipoBase, string> = {
  DOCUMENTOS: 'Documentos',
  LINKS: 'Links',
  FAQ: 'Perguntas e respostas',
  MISTA: 'Mista',
};

export const DESCRICAO_TIPO_BASE: Record<TipoBase, string> = {
  DOCUMENTOS: 'Arquivos como PDF, Word, PowerPoint, planilhas e textos: manuais, catálogos e políticas.',
  LINKS: 'Páginas públicas da internet, como o site ou a central de ajuda.',
  FAQ: 'Perguntas frequentes com a resposta que o agente deve dar.',
  MISTA: 'Combina documentos, links e perguntas e respostas na mesma base.',
};

/**
 * Rotas das bases. Sem `tenantId`, a conta cliente na própria empresa (`/knowledge-bases`); com `tenantId`, a equipe Upp na empresa aberta
 * (`/tenants/:id/knowledge-bases`, DEV-361). Corpos e respostas são os mesmos.
 */
export function basesApiDe(tenantId?: string) {
  const raiz = tenantId ? `/tenants/${encodeURIComponent(tenantId)}/knowledge-bases` : '/knowledge-bases';
  return {
    listar: (c: ConsultaBases, sinal?: AbortSignal) =>
      api.get<ResumoBase[]>(raiz, { consulta: { busca: c.busca, tipo: c.tipo && c.tipo !== 'TODOS' ? c.tipo : undefined, arquivadas: c.arquivadas ? 'true' : undefined }, sinal }),
    obter: (id: string, sinal?: AbortSignal) => api.get<DetalheBase>(`${raiz}/${id}`, { sinal }),
    criar: (corpo: { nome: string; descricao: string; tipo: TipoBase }) => api.post<DetalheBase>(raiz, corpo),
    atualizar: (id: string, corpo: { nome?: string; descricao?: string }) => api.patch<DetalheBase>(`${raiz}/${id}`, corpo),
    arquivar: (id: string) => api.post<DetalheBase>(`${raiz}/${id}/archive`),
    restaurar: (id: string) => api.post<DetalheBase>(`${raiz}/${id}/restore`),
    revisoes: (id: string, sinal?: AbortSignal) => api.get<RevisaoBase[]>(`${raiz}/${id}/revisions`, { sinal }),
    enviarDocumento: (id: string, arquivo: File, aoProgresso?: (p: number) => void, cardId?: string | null) =>
      enviarArquivo<{ item: ItemBase; revisao: { id: string; numero: number } }>(`${raiz}/${id}/items/document`, arquivo, { aoProgresso, campos: cardId ? { cardId } : undefined }),
    adicionarLink: (id: string, corpo: { url: string; titulo?: string; cardId?: string | null }) => api.post<{ item: ItemBase; revisao: { id: string; numero: number } }>(`${raiz}/${id}/items/link`, corpo),
    adicionarFaq: (id: string, corpo: { pergunta: string; resposta: string; cardId?: string | null }) => api.post<{ item: ItemBase; revisao: { id: string; numero: number } }>(`${raiz}/${id}/items/faq`, corpo),
    editarFaq: (id: string, itemId: string, corpo: { pergunta: string; resposta: string }) => api.put<{ item: ItemBase; revisao: { id: string; numero: number } }>(`${raiz}/${id}/items/${itemId}`, corpo),
    arquivarItem: (id: string, itemId: string) => api.post<unknown>(`${raiz}/${id}/items/${itemId}/archive`),
    tentarDeNovo: (id: string, itemId: string) => api.post<{ item: ItemBase }>(`${raiz}/${id}/items/${itemId}/retry`),
  };
}
export type BasesApi = ReturnType<typeof basesApiDe>;

/** As bases da própria empresa (conta cliente). As telas de base usam `useAmbienteBases().api`, que também serve à Upp. */
export const basesApi = basesApiDe();
