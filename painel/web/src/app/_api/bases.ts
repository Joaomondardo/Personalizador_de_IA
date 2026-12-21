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
  autor: { id: string | null; nome: string | null };
  modeloEmbedding: string | null;
  quantidadeItens: number;
  atual: boolean;
  criadoEm: string;
}

/** Quem usa a base e em que revisão (`GET /knowledge-bases/:id/uso`): a prévia de impacto antes de salvar. */
export interface UsoDaBase {
  baseId: string;
  revisaoAtual: { id: string; numero: number } | null;
  agentes: Array<{
    agenteId: string;
    nome: string;
    /** Revisão escolhida no rascunho; `null` = a base já saiu do rascunho, mas segue na versão publicada. */
    revisaoFixada: { id: string; numero: number } | null;
    publicada: boolean;
    publicadaNaRevisao: number | null;
    desatualizado: boolean;
    arquivado?: boolean;
  }>;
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

export const basesApi = {
  listar: (c: ConsultaBases, sinal?: AbortSignal) =>
    api.get<ResumoBase[]>('/knowledge-bases', { consulta: { busca: c.busca, tipo: c.tipo && c.tipo !== 'TODOS' ? c.tipo : undefined, arquivadas: c.arquivadas ? 'true' : undefined }, sinal }),
  obter: (id: string, sinal?: AbortSignal) => api.get<DetalheBase>(`/knowledge-bases/${id}`, { sinal }),
  criar: (corpo: { nome: string; descricao: string; tipo: TipoBase }) => api.post<DetalheBase>('/knowledge-bases', corpo),
  atualizar: (id: string, corpo: { nome?: string; descricao?: string }) => api.patch<DetalheBase>(`/knowledge-bases/${id}`, corpo),
  arquivar: (id: string) => api.post<DetalheBase>(`/knowledge-bases/${id}/archive`),
  restaurar: (id: string) => api.post<DetalheBase>(`/knowledge-bases/${id}/restore`),
  revisoes: (id: string, sinal?: AbortSignal) => api.get<RevisaoBase[]>(`/knowledge-bases/${id}/revisions`, { sinal }),
  enviarDocumento: (id: string, arquivo: File, aoProgresso?: (p: number) => void, cardId?: string | null) =>
    enviarArquivo<{ item: ItemBase; revisao: { id: string; numero: number } }>(`/knowledge-bases/${id}/items/document`, arquivo, { aoProgresso, campos: cardId ? { cardId } : undefined }),
  adicionarLink: (id: string, corpo: { url: string; titulo?: string; cardId?: string | null }) => api.post<{ item: ItemBase; revisao: { id: string; numero: number } }>(`/knowledge-bases/${id}/items/link`, corpo),
  adicionarFaq: (id: string, corpo: { pergunta: string; resposta: string; cardId?: string | null }) => api.post<{ item: ItemBase; revisao: { id: string; numero: number } }>(`/knowledge-bases/${id}/items/faq`, corpo),
  editarFaq: (id: string, itemId: string, corpo: { pergunta: string; resposta: string }) => api.put<{ item: ItemBase; revisao: { id: string; numero: number } }>(`/knowledge-bases/${id}/items/${itemId}`, corpo),
  uso: (id: string, sinal?: AbortSignal) => api.get<UsoDaBase>(`/knowledge-bases/${id}/uso`, { sinal }),
  /** Só o item copiado do cadastro (produtos e serviços) tem o texto lido e editado na base. */
  textoDoItem: (id: string, itemId: string, sinal?: AbortSignal) => api.get<{ texto: string }>(`/knowledge-bases/${id}/items/${itemId}/texto`, { sinal }),
  editarTexto: (id: string, itemId: string, texto: string) => api.put<{ item: ItemBase; revisao: { id: string; numero: number } }>(`/knowledge-bases/${id}/items/${itemId}`, { texto }),
  arquivarItem: (id: string, itemId: string) => api.post<unknown>(`/knowledge-bases/${id}/items/${itemId}/archive`),
  tentarDeNovo: (id: string, itemId: string) => api.post<{ item: ItemBase }>(`/knowledge-bases/${id}/items/${itemId}/retry`),
};
