export interface Empresa {
  id: string;
  /** Rótulo interno único (`tenants.company`). Nunca vai para URL, e-mail, sessão nem resposta ao cliente. */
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

/** Só configuração: a contagem de agentes em uso é do módulo `agentes` (dependência vai nessa direção). */
export interface VagasEmpresa {
  tenantId: string;
  acessoHabilitado: boolean;
  limiteAgentes: number;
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
  integracao: IntegracaoEmpresa;
  criadoEm: Date;
  atualizadoEm: Date;
}
