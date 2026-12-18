// Falhas de mensagem guardadas para reprocesso (so a conta Upp). A API nunca devolve texto, nome ou telefone do contato.
import { api } from '@/lib/api';

export type StatusFalha = 'PENDENTE' | 'REPROCESSANDO' | 'REPROCESSADA' | 'DESCARTADA' | 'EXPIRADA';
export type CodigoFalha = 'erro_provedor' | 'tempo_esgotado' | 'erro_interno';
export type MotivoBloqueio = 'FALHA_JA_TRATADA' | 'FALHA_EXPIRADA' | 'CONVERSA_SEGUIU' | 'AGENTE_NAO_PUBLICADO' | 'WEBHOOK_TROCADO';

export interface ItemFalha {
  id: string;
  agenteId: string;
  agenteNome: string;
  canalTipo: string;
  codigo: CodigoFalha | string;
  status: StatusFalha;
  criadoEm: string;
  expiraEm: string;
  tentativasReprocesso: number;
  reprocessavel: boolean;
  motivoBloqueio: MotivoBloqueio | null;
}

export interface PaginaFalhas {
  itens: ItemFalha[];
  proximoCursor: string | null;
}

export interface ResultadoLote {
  aceitos: number;
  recusados: Array<{ id: string; motivo: string }>;
}

export const MAXIMO_LOTE = 50;

export const ROTULO_STATUS_FALHA: Record<StatusFalha, string> = {
  PENDENTE: 'Pendente',
  REPROCESSANDO: 'Reprocessando',
  REPROCESSADA: 'Reprocessada',
  DESCARTADA: 'Descartada',
  EXPIRADA: 'Expirada',
};

export const ROTULO_CODIGO_FALHA: Record<string, string> = {
  erro_provedor: 'Falha no provedor de IA',
  tempo_esgotado: 'Tempo esgotado',
  erro_interno: 'Erro interno',
};

/** Por que uma falha nao pode (mais) ser reprocessada. Serve tambem para o `codigo` do 409 e o `motivo` do lote. */
export const ROTULO_BLOQUEIO: Record<string, string> = {
  CONVERSA_SEGUIU: 'A conversa já continuou',
  WEBHOOK_TROCADO: 'O webhook foi trocado depois da falha',
  AGENTE_NAO_PUBLICADO: 'O agente não está publicado',
  FALHA_EXPIRADA: 'Prazo de 24 horas vencido',
  FALHA_JA_TRATADA: 'Já tratada',
  FALHA_NAO_ENCONTRADA: 'Falha não encontrada',
};

export const falhasApi = {
  listar: (tenantId: string, c: { agenteId?: string; status?: StatusFalha | ''; limite?: number; cursor?: string | null }, sinal?: AbortSignal) =>
    api.get<PaginaFalhas>(`/tenants/${tenantId}/failed-messages`, { sinal, consulta: { agenteId: c.agenteId, status: c.status, limite: c.limite, cursor: c.cursor } }),
  reprocessar: (tenantId: string, falhaId: string) => api.post<{ jobId: string }>(`/tenants/${tenantId}/failed-messages/${falhaId}/reprocess`),
  reprocessarLote: (tenantId: string, ids: string[]) => api.post<ResultadoLote>(`/tenants/${tenantId}/failed-messages/reprocess`, { ids }),
  descartar: (tenantId: string, falhaId: string) => api.post<void>(`/tenants/${tenantId}/failed-messages/${falhaId}/discard`),
};
