// Habilidades: uma tela, duas familias de rota. A escolha abaixo e so conveniencia; quem autoriza e a API
// (conta cliente nas globais e conta Upp nas /tenant/* levam 403).
import { api } from '@/lib/api';

/** Catalogo global (conta Upp). */
export interface Habilidade {
  chave: string;
  nome: string;
  descricao: string;
  tipo: string;
  fase: 1 | 2;
  implementada: boolean;
  habilitada: boolean;
  ordem: number;
}

/** Visao da empresa (conta cliente). */
export interface HabilidadeEmpresa {
  chave: string;
  nome: string;
  descricao: string;
  tipo: string;
  fase: 1 | 2;
  ordem: number;
  implementada: boolean;
  liberadaPelaUpp: boolean;
  habilitadaNaEmpresa: boolean;
  /** implementada, liberada pela Upp e ligada pela empresa. */
  efetiva: boolean;
}

export const habilidadesApi = {
  /** GET /skills */
  listarGlobais: (sinal?: AbortSignal) => api.get<{ itens: Habilidade[] }>('/skills', { sinal }),
  /** PATCH /skills/:chave */
  atualizarGlobal: (chave: string, corpo: { habilitada?: boolean; nome?: string; descricao?: string }) => api.patch<Habilidade>(`/skills/${chave}`, corpo),
  /** GET /tenant/skills; com `tenantId`, a Upp lê as de uma empresa (GET /tenants/:id/skills). */
  listarDaEmpresa: (sinal?: AbortSignal, tenantId?: string) => api.get<{ itens: HabilidadeEmpresa[] }>(tenantId ? `/tenants/${encodeURIComponent(tenantId)}/skills` : '/tenant/skills', { sinal }),
  /** PATCH /tenant/skills/:chave */
  alterarDaEmpresa: (chave: string, habilitada: boolean) => api.patch<HabilidadeEmpresa>(`/tenant/skills/${chave}`, { habilitada }),
};

/** Nome do tipo da habilidade para as telas (o codigo interno nunca aparece). */
export const ROTULO_TIPO_HABILIDADE: Record<string, string> = { leitura: 'Consulta', escrita: 'Escrita', acao_atendimento: 'Ação no atendimento' };
