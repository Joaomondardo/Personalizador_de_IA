// Empresas: visao do cliente (dados da propria empresa) e da Upp (gestao).
import { api } from '@/lib/api';

export interface DadosEmpresaCliente {
  id: string;
  nome: string;
  setor: string;
  produtos: string;
  diferenciais: string;
  publicoAlvo: string;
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
}

export const LIMITES_DADOS = { nome: 120, setor: 200, produtos: 5000, diferenciais: 2000, publicoAlvo: 1000 } as const;

// ---- Dados da empresa com rascunho, publicacao e versoes (DEV-364: EMP-3, HIS-3; tela no EMP-6) ----

/** Os seis campos, na ordem da tela. O CNPJ chega normalizado (14 caracteres, sem mascara). */
export const CAMPOS_DADOS_EMPRESA = ['razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo'] as const;
export type CampoDadosEmpresa = (typeof CAMPOS_DADOS_EMPRESA)[number];
export type DadosEmpresa = Record<CampoDadosEmpresa, string>;

/** Os mesmos limites da API (`LIMITES_DADOS_EMPRESA`, dados-empresa.ts). O do CNPJ cabe a mascara. */
export const LIMITES_DADOS_EMPRESA: Readonly<Record<CampoDadosEmpresa, number>> = { razaoSocial: 120, nomeFantasia: 120, cnpj: 18, setor: 200, diferenciais: 2000, publicoAlvo: 1000 };

/** Mesmo limite da nota de publicacao dos agentes (`NOTA_MAXIMA_EMPRESA` na API). */
export const NOTA_MAXIMA_EMPRESA = 280;

export interface VisaoDadosEmpresa {
  rascunho: { dados: DadosEmpresa; revisao: number; atualizadoEm: string; atualizadoPorNome: string | null };
  /** Ultima versao publicada; `null` antes da 1a publicacao. */
  publicada: { numero: number; dados: DadosEmpresa; nota: string; autorNome: string; criadoEm: string } | null;
  /** O rascunho difere do publicado (ou nada foi publicado ainda). */
  temAlteracoes: boolean;
}

export interface ResumoVersaoEmpresa {
  numero: number;
  nota: string;
  autorNome: string;
  criadoEm: string;
  vigente: boolean;
}

export interface DetalheVersaoEmpresa extends ResumoVersaoEmpresa {
  dados: DadosEmpresa;
}

/**
 * Rotas dos dados da empresa. Sem `tenantId`, a conta cliente na propria empresa (`/tenants/atual/empresa`: o gestor escreve, o leitor so
 * le); com `tenantId`, a Upp em qualquer empresa (`/tenants/:id/empresa`). As escritas levam a revisao que a tela leu: se outra pessoa
 * gravou depois, a API recusa com 409 RASCUNHO_DESATUALIZADO.
 */
export function dadosEmpresaApi(tenantId?: string) {
  const base = tenantId ? `/tenants/${encodeURIComponent(tenantId)}/empresa` : '/tenants/atual/empresa';
  return {
    obter: (sinal?: AbortSignal) => api.get<VisaoDadosEmpresa>(base, { sinal }),
    salvar: (revisaoBase: number, campos: Partial<DadosEmpresa>) => api.patch<VisaoDadosEmpresa>(base, { revisaoBase, ...campos }),
    publicar: (nota: string, revisaoBase: number) => api.post<VisaoDadosEmpresa>(`${base}/publish`, { nota, revisaoBase }),
    descartar: (revisaoBase: number) => api.post<VisaoDadosEmpresa>(`${base}/discard`, { revisaoBase }),
    versoes: async (sinal?: AbortSignal) => (await api.get<{ itens: ResumoVersaoEmpresa[] }>(`${base}/versions`, { sinal })).itens,
    versao: (numero: number, sinal?: AbortSignal) => api.get<DetalheVersaoEmpresa>(`${base}/versions/${numero}`, { sinal }),
    restaurar: (numero: number, corpo: { confirmar?: boolean; revisaoBase?: number }) => api.post<VisaoDadosEmpresa>(`${base}/versions/${numero}/restore`, corpo),
  };
}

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
