import { api } from '@/lib/api';
import type { Tarefa } from '../_guias/tipos';

/** Guia da equipe Upp. O texto nao fica no codigo do painel: a API o entrega so a uma conta da Upp (as outras recebem 403). */
export interface GuiaUpp {
  descricao: string;
  tarefas: readonly Tarefa[];
}

export const guiaUppApi = {
  obter: (sinal?: AbortSignal) => api.get<GuiaUpp>('/upp-guide', { sinal }),
};
