// Cliente do "Testar base" (GET .../knowledge-bases/:id/test e POST .../test/questions): o gestor do cliente na própria empresa e, com `tenantId`,
// a equipe Upp na empresa aberta (DEV-361), com cota e chave próprias.
// Formato conforme painel/api/src/modulos/teste (teste-base.controller). A conversa nunca é guardada: fica só na tela.
import { http, detalhesDe } from './agentes-http';
import { ErroApi } from '@/lib/api';

export type MotivoIndisponivel = 'SEM_ITENS_PRONTOS' | 'SEM_PROVEDOR' | 'REPROCESSAR';

export interface EstadoTesteBase {
  disponivel: boolean;
  motivo: MotivoIndisponivel | null;
  arquivada: boolean;
  itens: { prontos: number; processando: number; comErro: number };
  provedor: { nome: string; modelo: string } | null;
  limiteDiario: number;
  restanteHoje: number;
}

export type TipoTrecho = 'documento' | 'link' | 'faq';
export type FaixaRelevancia = 'alta' | 'media' | 'baixa';

export interface TrechoTeste {
  itemId: string | null;
  nome: string;
  tipo: TipoTrecho;
  texto: string;
  /** De 0 a 1. */
  similaridade: number;
  faixa: FaixaRelevancia;
  usado: boolean;
}

export interface RespostaTesteBase {
  encontrou: boolean;
  resposta: string;
  trechos: TrechoTeste[];
  modelo: { provedor: string; resposta: string | null; embedding: string | null };
  consumo: { tokensEntrada: number; tokensSaida: number; chamadasModelo: number; duracaoMs: number };
  demonstracao: boolean;
  restanteHoje: number;
}

export const PERGUNTA_MAX = 500;

export function testarBaseApiDe(tenantId?: string) {
  const raiz = tenantId ? `/tenants/${encodeURIComponent(tenantId)}/knowledge-bases` : '/knowledge-bases';
  return {
    estado: (baseId: string, sinal?: AbortSignal) => http.get<EstadoTesteBase>(`${raiz}/${encodeURIComponent(baseId)}/test`, sinal),
    perguntar: (baseId: string, pergunta: string) => http.post<RespostaTesteBase>(`${raiz}/${encodeURIComponent(baseId)}/test/questions`, { pergunta }),
  };
}

/** Segundos de espera pedidos pela API (429), ou null. Limitado a 1 hora para a contagem não ficar absurda. */
export function segundosDeEspera(e: unknown): number | null {
  if (!(e instanceof ErroApi) || e.status !== 429) return null;
  const v = detalhesDe(e)?.aguardarSegundos;
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  return Math.min(Math.ceil(v), 3600);
}
