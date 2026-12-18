// Empresas: visao do cliente (dados da propria empresa) e da Upp (gestao).
import { api } from '@/lib/api';

export interface DadosEmpresaCliente {
  id: string;
  nome: string;
  setor: string;
  produtos: string;
  diferenciais: string;
  publicoAlvo: string;
  horarioAtendimento: string;
  limiteAgentes: number;
}

/** Visao da Upp: so se a empresa tem token do Uppchannel. O webhook e por agente (ver `webhooks.ts`). */
export interface IntegracaoEmpresa {
  uppchannelConfigurada: boolean;
}

export interface EmpresaUpp {
  /** uuid da conta da empresa no Uppchannel (o `company`). */
  id: string;
  /** Rotulo interno (gerado pelo servidor). Nunca vai em URL. */
  slug: string;
  nome: string;
  master: boolean;
  ativo: boolean;
  acessoHabilitado: boolean;
  limiteAgentes: number;
  setor: string;
  produtos: string;
  diferenciais: string;
  publicoAlvo: string;
  horarioAtendimento: string;
  integracao: IntegracaoEmpresa;
  criadoEm: string;
  atualizadoEm: string;
}

export interface CamposDadosEmpresa {
  nome?: string;
  setor?: string;
  produtos?: string;
  diferenciais?: string;
  publicoAlvo?: string;
  horarioAtendimento?: string;
}

export const LIMITES_DADOS = { nome: 120, setor: 200, produtos: 5000, diferenciais: 2000, publicoAlvo: 1000, horarioAtendimento: 1000 } as const;

export const empresasApi = {
  dadosAtuais: (sinal?: AbortSignal) => api.get<DadosEmpresaCliente>('/tenants/atual/dados', { sinal }),
  salvarDadosAtuais: (corpo: CamposDadosEmpresa) => api.patch<DadosEmpresaCliente>('/tenants/atual/dados', corpo),
  listar: (busca?: string, sinal?: AbortSignal) => api.get<{ itens: EmpresaUpp[] }>('/tenants', { consulta: { busca }, sinal }),
  obter: (id: string, sinal?: AbortSignal) => api.get<EmpresaUpp>(`/tenants/${id}`, { sinal }),
  /** `company` e o uuid da conta da empresa no Uppchannel (vira o id da empresa). O servidor gera o rotulo interno (slug). */
  criar: (corpo: { company: string; nome: string; setor?: string; produtos?: string; diferenciais?: string; publicoAlvo?: string }) => api.post<EmpresaUpp>('/tenants', corpo),
  salvarDados: (id: string, corpo: CamposDadosEmpresa) => api.patch<EmpresaUpp>(`/tenants/${id}/dados`, corpo),
  alterarAcesso: (id: string, acessoHabilitado: boolean) => api.patch<EmpresaUpp>(`/tenants/${id}/acesso`, { acessoHabilitado }),
  alterarLimite: (id: string, limiteAgentes: number) => api.patch<EmpresaUpp>(`/tenants/${id}/limite`, { limiteAgentes }),
  /** Encerra as sessoes abertas da empresa (quem estiver dentro precisa entrar de novo pelo Uppchannel). */
};
