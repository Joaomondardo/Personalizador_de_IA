import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroConflito } from '../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../compartilhado/domain/transacao';
import { ProdutosNaBaseApi } from '../../empresas/application/api/produtos-na-base.api';

/**
 * Em `COPIADO`, o texto do cadastro e o item da base são iguais e os dois ficam congelados (DEV-363, seção 6, regra 8).
 * Chame com a linha da base já travada: a cópia, o corte e o descarte travam a mesma linha antes de mudar o estado.
 */
@Injectable()
export class TravaProdutosNaBase {
  constructor(@Inject(ProdutosNaBaseApi) private readonly produtos: ProdutosNaBaseApi) {}

  async exigirItemLivre(ctx: ContextoAcesso, baseId: string, itemLogicoId: string, t: TransacaoCtx): Promise<void> {
    const linha = await this.produtos.obter(ctx, ctx.exigirTenant(), t);
    if (linha?.estado === 'COPIADO' && linha.baseId === baseId && linha.itemLogicoId === itemLogicoId) this.recusar();
  }

  async exigirBaseLivre(ctx: ContextoAcesso, baseId: string, t: TransacaoCtx): Promise<void> {
    const linha = await this.produtos.obter(ctx, ctx.exigirTenant(), t);
    if (linha?.estado === 'COPIADO' && linha.baseId === baseId) this.recusar();
  }

  /** O item é o texto de produtos copiado do cadastro, em qualquer estado. */
  async ehItemCopiado(ctx: ContextoAcesso, baseId: string, itemLogicoId: string, t?: TransacaoCtx): Promise<boolean> {
    const linha = await this.produtos.obter(ctx, ctx.exigirTenant(), t);
    return linha !== null && linha.baseId === baseId && linha.itemLogicoId === itemLogicoId;
  }

  private recusar(): never {
    // Textos aprovados pelo João em 21/12 (docs/especificacoes/dev-363-produtos-na-base.md, seção 7).
    throw new ErroConflito('Este conteúdo está sendo levado para a base. Tente de novo em instantes.', 'PRODUTOS_EM_MIGRACAO');
  }
}
