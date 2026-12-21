import { Injectable } from '@nestjs/common';
import { nomeParaOCliente } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { EstadoProdutosNaBase, GravacaoProdutosNaBase, ProdutosNaBase } from '../../domain/produtos-na-base';
import type { ProdutosNaBaseRepositorio } from '../../domain/repositories/produtos-na-base-repositorio';

@Injectable()
export class ProdutosNaBasePrismaRepository implements ProdutosNaBaseRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async travar(ctx: ContextoAcesso, tenantId: string, t: TransacaoCtx): Promise<void> {
    await this.prisma.executar(ctx, t, (tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`produtos-na-base:${tenantId}`}::text, 0))`);
  }

  async obter(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<ProdutosNaBase | null> {
    const l = await this.prisma.executar(ctx, t, (tx) => tx.produtosNaBase.findUnique({ where: { tenantId } }));
    if (!l) return null;
    return { tenantId, estado: l.estado as EstadoProdutosNaBase, baseId: l.baseId, itemLogicoId: l.itemLogicoId, revisaoId: l.revisaoId, hashOrigem: l.hashOrigem, copiadoEm: l.copiadoEm, revisao: l.revisao };
  }

  async gravar(ctx: ContextoAcesso, tenantId: string, { marcar, revisaoLida, ...dados }: GravacaoProdutosNaBase, t: TransacaoCtx): Promise<void> {
    // A empresa consegue ler esta tabela no banco: o nome da pessoa da Upp fica só na auditoria.
    const linha = { ...dados, [marcar]: new Date(), atualizadoPorId: ctx.usuarioId, atualizadoPorNome: nomeParaOCliente(ctx).slice(0, 200) };
    await this.prisma.executar(ctx, t, async (tx) => {
      if (revisaoLida === null) {
        await tx.produtosNaBase.create({ data: { tenantId, ...linha } });
        return;
      }
      const { count } = await tx.produtosNaBase.updateMany({ where: { tenantId, revisao: revisaoLida }, data: { ...linha, revisao: { increment: 1 } } });
      if (count !== 1) throw new ErroConflito('Os produtos e serviços desta empresa mudaram. Tente de novo.', 'PRODUTOS_ALTERADOS');
    });
  }
}
