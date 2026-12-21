export interface Empresa {
  id: string;
  /** Rótulo interno único (`tenants.company`). Nunca vai para URL, e-mail, sessão nem resposta ao cliente. */
  slug: string;
  /** Nome mostrado no login e nas listas: o nome fantasia publicado ou, antes da 1ª publicação, o nome interno (DEV-364, decisão de 18/12). */
  nome: string;
  /** Nome interno da conta (`tenants.nome`), definido pela Upp na criação. */
  nomeInterno: string;
  master: boolean;
  ativo: boolean;
  acessoHabilitado: boolean;
  /** Produtos e serviços: fica em `tenants` até a E3. Setor, diferenciais e público-alvo vivem nos dados da empresa (DEV-364, EMP-4). */
  produtos: string;
  /** Cookies emitidos antes deste instante não valem mais (encerrar sessões da conta). */
  sessoesValidasDesde: Date;
}

export interface EquipeEmpresa {
  id: string;
  tenantId: string;
  nome: string;
  /** Identificador da equipe no Uppchannel (destino da transferência). */
  uppchannelId: string;
  ativa: boolean;
}

/** Liberação do acesso ao Personalizador. Sem limite de agentes desde 18/12 (rodada 6). */
export interface AcessoEmpresa {
  tenantId: string;
  acessoHabilitado: boolean;
}

/** Segredos do tenant já decifrados, para os adaptadores de canal. Nunca vão para resposta HTTP nem log. */
export interface CredenciaisEmpresa {
  uppchannelToken: string | null;
}

/** Resumo da integração: nunca carrega o token nem o segredo, só o que a tela pode mostrar. */
export interface IntegracaoEmpresa {
  uppchannelConfigurada: boolean;
  /** Quatro últimos caracteres do token Uppchannel, só para o painel reconhecer qual está salvo. */
  uppchannelTokenFinal: string | null;
}

export interface EmpresaDetalhada extends Empresa {
  /** Páginas de imagem e PDF escaneado que a IA pode ler por dia. Zero desliga. Só o administrador da Upp altera. */
  limitePaginasVisao: number;
  integracao: IntegracaoEmpresa;
  criadoEm: Date;
  atualizadoEm: Date;
}
