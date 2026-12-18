import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EmpresaDetalhada, EquipeEmpresa } from '../empresa';

export interface NovaEmpresa {
  /** Id do tenant = `company` da URL = id da conta no UppChannel, informado pela Upp. */
  id: string;
  /** Rótulo interno gerado pelo servidor. */
  slug: string;
  nome: string;
  setor: string;
  produtos: string;
  diferenciais: string;
  publicoAlvo: string;
}

export interface PatchEmpresa {
  nome?: string;
  setor?: string;
  produtos?: string;
  diferenciais?: string;
  publicoAlvo?: string;
  /** Horário de atendimento da EQUIPE humana (texto livre, até 1000). Não entra em `NovaEmpresa`: nasce vazio e se edita depois. */
  horarioAtendimento?: string;
  acessoHabilitado?: boolean;
  limiteAgentes?: number;
}

export interface NovaIntegracao {
  /** `undefined` mantém; `null` remove; texto já cifrado grava. */
  uppchannelTokenCifrado?: string | null;
  uppchannelTokenFinal?: string | null;
}

export interface SegredosEmpresa {
  uppchannelTokenCifrado: string | null;
}

/** Todo método recebe `ctx` primeiro e, quando faz parte de operação atômica, `t`. Escritas exigem escopo global. */
export interface EmpresaRepositorio {
  buscarPorId(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<EmpresaDetalhada | null>;
  listar(ctx: ContextoAcesso, busca?: string): Promise<EmpresaDetalhada[]>;
  criar(ctx: ContextoAcesso, dados: NovaEmpresa, t?: TransacaoCtx): Promise<EmpresaDetalhada>;
  atualizar(ctx: ContextoAcesso, id: string, patch: PatchEmpresa, t?: TransacaoCtx): Promise<EmpresaDetalhada>;
  gravarIntegracao(ctx: ContextoAcesso, id: string, dados: NovaIntegracao, t?: TransacaoCtx): Promise<EmpresaDetalhada>;
  revogarSessoes(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<void>;
  lerSegredos(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<SegredosEmpresa | null>;

  listarEquipes(ctx: ContextoAcesso, tenantId: string, apenasAtivas: boolean): Promise<EquipeEmpresa[]>;
  buscarEquipe(ctx: ContextoAcesso, tenantId: string, equipeId: string, t?: TransacaoCtx): Promise<EquipeEmpresa | null>;
}

export const EMPRESA_REPOSITORIO = Symbol('EMPRESA_REPOSITORIO');
