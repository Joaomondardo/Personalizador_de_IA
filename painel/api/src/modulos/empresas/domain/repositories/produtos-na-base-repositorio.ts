import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { GravacaoProdutosNaBase, ProdutosNaBase } from '../produtos-na-base';

export interface ProdutosNaBaseRepositorio {
  /** Trava da empresa até o fim da transação: as ações da Upp e a edição do texto do cadastro rodam uma por vez. */
  travar(ctx: ContextoAcesso, tenantId: string, t: TransacaoCtx): Promise<void>;
  obter(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<ProdutosNaBase | null>;
  /** Cria ou atualiza a linha. Revisão diferente da lida: `ErroConflito`. */
  gravar(ctx: ContextoAcesso, tenantId: string, dados: GravacaoProdutosNaBase, t: TransacaoCtx): Promise<void>;
}

export const PRODUTOS_NA_BASE_REPOSITORIO = Symbol('PRODUTOS_NA_BASE_REPOSITORIO');
