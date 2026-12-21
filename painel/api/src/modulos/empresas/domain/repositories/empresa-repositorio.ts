import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EmpresaDetalhada, EquipeEmpresa } from '../empresa';

export interface NovaEmpresa {
  /** Id do tenant = `company` da URL = id da conta no Uppchannel, informado pela Upp. */
  id: string;
  /** Rótulo interno gerado pelo servidor. */
  slug: string;
  /** Nome interno da conta (`tenants.nome`). */
  nome: string;
  /** Setor, diferenciais e público-alvo vão só para o rascunho dos dados da empresa (DEV-364, EMP-4); produtos fica em `tenants` até a E3. */
  setor: string;
  produtos: string;
  diferenciais: string;
  publicoAlvo: string;
}

export interface PatchEmpresa {
  /** Nome interno da conta. Só a Upp altera. */
  nome?: string;
  produtos?: string;
  acessoHabilitado?: boolean;
  /** Só o MASTER altera. */
  limitePaginasVisao?: number;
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
