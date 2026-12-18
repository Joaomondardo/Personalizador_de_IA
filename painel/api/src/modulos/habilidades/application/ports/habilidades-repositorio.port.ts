import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { Habilidade, HabilidadeDaEmpresa } from '../../domain/habilidade';

export interface AlteracaoHabilidade {
  habilitada?: boolean;
  nome?: string;
  descricao?: string;
}

export interface HabilidadesRepositorio {
  /**
   * Catálogo completo ordenado por `ordem` e `chave`. Em escopo de tenant, `habilitada` já é a
   * habilitação EFETIVA para a empresa (global E `tenant_skills`, ausência de linha = habilitada).
   * Em escopo global é o estado do catálogo.
   */
  listar(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<Habilidade[]>;
  /** Catálogo com o estado da empresa do contexto (só escopo de tenant). */
  listarDaEmpresa(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<HabilidadeDaEmpresa[]>;
  /** Grava a escolha da empresa do contexto (nunca de outra). */
  definirDaEmpresa(ctx: ContextoAcesso, chave: string, habilitada: boolean, t?: TransacaoCtx): Promise<void>;
  obter(ctx: ContextoAcesso, chave: string, t?: TransacaoCtx): Promise<Habilidade | null>;
  /** Nunca altera `implementada`. Devolve `null` se a chave não existe. */
  atualizar(ctx: ContextoAcesso, chave: string, alteracao: AlteracaoHabilidade, t?: TransacaoCtx): Promise<Habilidade | null>;
}

export const HABILIDADES_REPOSITORIO = Symbol('HABILIDADES_REPOSITORIO');
