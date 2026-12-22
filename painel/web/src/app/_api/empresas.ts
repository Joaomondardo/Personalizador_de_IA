// Empresas: visao do cliente (dados da propria empresa) e da Upp (gestao).
import { api } from '@/lib/api';

/** Rota de transicao `/tenants/atual/dados`. Setor, diferenciais e publico-alvo sairam (DEV-364, EMP-4): ficam em `dadosEmpresaApi`. */
export interface DadosEmpresaCliente {
  id: string;
  nome: string;
  produtos: string;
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
  /** Paginas de imagem e PDF escaneado que a IA pode ler por dia. Zero desliga a leitura. */
  limitePaginasVisao: number;
  produtos: string;
  integracao: IntegracaoEmpresa;
  criadoEm: string;
  atualizadoEm: string;
}

/** Rota de transicao `/tenants/.../dados`: o nome interno (so a Upp) e produtos e servicos (ate a E3). */
export interface CamposDadosEmpresa {
  nome?: string;
  produtos?: string;
}

export const LIMITES_DADOS = { nome: 120, produtos: 5000 } as const;

// ---- Dados da empresa com rascunho, publicacao e versoes (DEV-364: EMP-3, HIS-3; tela no EMP-6) ----

/** Os seis campos, na ordem da tela. O CNPJ chega normalizado (14 caracteres, sem mascara). */
export const CAMPOS_DADOS_EMPRESA = ['razaoSocial', 'nomeFantasia', 'cnpj', 'setor', 'diferenciais', 'publicoAlvo'] as const;
export type CampoDadosEmpresa = (typeof CAMPOS_DADOS_EMPRESA)[number];
export type TextosDadosEmpresa = Record<CampoDadosEmpresa, string>;

/** Horario de funcionamento (Frente H): "HH:MM" em 24 h, de 15 em 15 minutos; o fim pode ser "24:00". */
export interface PeriodoEmpresa {
  inicio: string;
  fim: string;
}
export interface DiaEmpresa {
  aberto: boolean;
  /** Vazia quando fechado; 1 ou 2 quando aberto. */
  periodos: PeriodoEmpresa[];
}
/** Sete dias, de segunda (0) a domingo (6). `null` = nao informado (nao e obrigatorio). */
export interface HorarioEmpresa {
  dias: DiaEmpresa[];
}

/** Canais de contato (Frente H, item 2). Todos opcionais. A API guarda telefone e CEP so com digitos e os links com https. */
export interface EnderecoEmpresa {
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
}
export interface CanaisEmpresa {
  telefone: string;
  whatsapp: string;
  email: string;
  site: string;
  endereco: EnderecoEmpresa;
  instagram: string;
  facebook: string;
  tiktok: string;
  linkedin: string;
  outras: Array<{ nome: string; link: string }>;
}

export type DadosEmpresa = TextosDadosEmpresa & { horario: HorarioEmpresa | null; canais: CanaisEmpresa | null };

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
  /** Campos (`empresa.*`) que mudaram desde a versao anterior. `null` na primeira versao. */
  mudou: string[] | null;
}

export interface DetalheVersaoEmpresa extends Omit<ResumoVersaoEmpresa, 'mudou'> {
  dados: DadosEmpresa;
}

/** `GET .../empresa/versions/compare?a=&b=`: so os campos que mudaram, em texto; vazio = nao informado naquela versao. */
export interface ComparacaoVersoesEmpresa {
  a: number;
  b: number;
  etapas: Array<{ etapa: 'empresa'; mudancas: Array<{ campo: string; de: string; para: string }> }>;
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
    comparar: (a: number, b: number, sinal?: AbortSignal) => api.get<ComparacaoVersoesEmpresa>(`${base}/versions/compare`, { consulta: { a, b }, sinal }),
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
  /** So o administrador da Upp. Inteiro de 0 a 10.000. */
  alterarLimiteVisao: (id: string, limitePaginasVisao: number) => api.patch<EmpresaUpp>(`/tenants/${id}/limite-visao`, { limitePaginasVisao }),
  /** Encerra as sessoes abertas da empresa (quem estiver dentro precisa entrar de novo pelo Uppchannel). */
};

/** "Produtos e serviços" na etapa do agente: a parte do cadastro da empresa que o editor lê e grava. */
export const produtosApi = {
  obter: async (sinal?: AbortSignal) => (await empresasApi.dadosAtuais(sinal)).produtos,
  salvar: async (corpo: CamposDadosEmpresa) => (await empresasApi.salvarDadosAtuais(corpo)).produtos,
};
/** Na Área da Upp. Gravar é só do administrador (P13 e P16 do DEV-361). */
export const produtosApiDe = (tenantId: string): typeof produtosApi => ({
  obter: async (sinal) => (await empresasApi.obter(tenantId, sinal)).produtos,
  salvar: async (corpo) => (await empresasApi.salvarDados(tenantId, corpo)).produtos,
});
