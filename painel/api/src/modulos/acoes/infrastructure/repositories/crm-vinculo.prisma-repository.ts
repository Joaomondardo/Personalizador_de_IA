import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { CardVinculado, ChaveVinculoCrm, CrmVinculoRepositorio } from '../../application/ports/crm-vinculo-repositorio.port';

@Injectable()
export class CrmVinculoPrismaRepository implements CrmVinculoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async obter(ctx: ContextoAcesso, c: ChaveVinculoCrm): Promise<CardVinculado | null> {
    const l = await this.prisma.executar(ctx, undefined, (tx) =>
      tx.crmCardVinculo.findFirst({ where: { tenantId: c.tenantId, agentId: c.agenteId, conversaId: c.conversaId, simulado: c.simulado } }),
    );
    return l ? { cardId: l.cardId, painelId: l.painelId, contatoId: l.contatoId } : null;
  }

  async gravar(ctx: ContextoAcesso, c: ChaveVinculoCrm, card: CardVinculado): Promise<boolean> {
    return this.prisma.executar(ctx, undefined, async (tx) => {
      // createMany + skipDuplicates (ON CONFLICT DO NOTHING): o índice único (tenant, agente, conversa, simulado) decide quem gravou primeiro.
      const r = await tx.crmCardVinculo.createMany({
        skipDuplicates: true,
        data: [{ tenantId: c.tenantId, agentId: c.agenteId, conversaId: c.conversaId, simulado: c.simulado, cardId: card.cardId, painelId: card.painelId, contatoId: card.contatoId }],
      });
      return r.count > 0;
    });
  }
}
