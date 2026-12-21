import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { BaseDeProdutosApi } from '../../../conhecimento/application/api/base-de-produtos.api';
import { ProdutosNaBaseApi } from '../../../empresas/application/api/produtos-na-base.api';

export type EstadoDosProdutos =
  | { estado: 'ORIGEM'; origemPreservada: true }
  | { estado: 'COPIADO' | 'CORTADO'; baseId: string; itemLogicoId: string; numeroRevisaoDaCopia: number | null; copiadoEm: string | null; origemPreservada: true };

/** Estado para o gestor e para a Upp. Quem agiu nunca vai na resposta; a cópia descartada aparece como `ORIGEM`. */
@Injectable()
export class ConsultarProdutosNaBaseUseCase {
  constructor(
    @Inject(ProdutosNaBaseApi) private readonly produtos: ProdutosNaBaseApi,
    @Inject(BaseDeProdutosApi) private readonly base: BaseDeProdutosApi,
  ) {}

  /** `ctx` já no escopo da empresa. */
  async executar(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<EstadoDosProdutos> {
    const tenantId = ctx.exigirTenant();
    await this.produtos.exigirEmpresa(ctx, tenantId, t);
    const linha = await this.produtos.obter(ctx, tenantId, t);
    if (!linha || linha.estado === 'DESCARTADO') return { estado: 'ORIGEM', origemPreservada: true };
    const revisoes = await this.base.revisoes(ctx, linha.itemLogicoId, [linha.revisaoId], t);
    return {
      estado: linha.estado,
      baseId: linha.baseId,
      itemLogicoId: linha.itemLogicoId,
      numeroRevisaoDaCopia: revisoes.get(linha.revisaoId)?.numero ?? null,
      copiadoEm: linha.copiadoEm?.toISOString() ?? null,
      origemPreservada: true,
    };
  }
}
