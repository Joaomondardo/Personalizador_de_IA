import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { EntradaRepositorio } from '../../domain/repositories/entrada-repositorio';

@Injectable()
export class EntradaPrismaRepository implements EntradaRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async registrarNonce(ctx: ContextoAcesso, dados: { tenantId: string; nonceHash: string; expiraEm: Date }): Promise<boolean> {
    return this.prisma.executar(ctx, undefined, async (tx) => {
      // Descarte oportunista dos vencidos (com folga de 1 min). Não depende do resultado do insert.
      await tx.entradaUsada.deleteMany({ where: { expiraEm: { lt: new Date(Date.now() - 60_000) } } });
      // ON CONFLICT DO NOTHING: o reuso vira `count = 0`, nunca uma exceção que derrube a transação.
      const { count } = await tx.entradaUsada.createMany({ data: [dados], skipDuplicates: true });
      return count === 1;
    });
  }
}
