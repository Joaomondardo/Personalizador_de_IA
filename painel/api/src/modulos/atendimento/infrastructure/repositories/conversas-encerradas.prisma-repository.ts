import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { ChaveConversaEncerrada, ConversasEncerradasRepositorio } from '../../application/ports/conversas-encerradas-repositorio.port';
import type { MotivoConversaEncerrada } from '../../domain/atendimento';

/** SQL parametrizado no mesmo molde de `falhas.prisma-repository.ts`: o RLS vale pelo contexto (empresa, ou global na limpeza). */
@Injectable()
export class ConversasEncerradasPrismaRepository implements ConversasEncerradasRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(ctx: ContextoAcesso, c: ChaveConversaEncerrada, motivo: MotivoConversaEncerrada): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      INSERT INTO conversas_encerradas (tenant_id, agent_id, canal_tipo, conversa_id, motivo)
      VALUES (${tenantId}::uuid, ${c.agenteId}::uuid, ${c.canalTipo}, ${c.conversaId}, ${motivo})
      ON CONFLICT (tenant_id, agent_id, canal_tipo, conversa_id)
      DO UPDATE SET motivo = EXCLUDED.motivo, encerrada_em = now(), atualizado_em = now()`);
  }

  async encerradaDesde(ctx: ContextoAcesso, c: ChaveConversaEncerrada, desde: Date): Promise<boolean> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.comContexto(ctx, (tx) => tx.$queryRaw<Array<{ achou: number }>>`
      SELECT 1 AS achou FROM conversas_encerradas
      WHERE tenant_id = ${tenantId}::uuid AND agent_id = ${c.agenteId}::uuid AND canal_tipo = ${c.canalTipo} AND conversa_id = ${c.conversaId}
        AND encerrada_em > ${desde}::timestamptz
      LIMIT 1`);
    return linhas.length > 0;
  }

  apagarAnterioresA(ctx: ContextoAcesso, antesDe: Date): Promise<number> {
    const tenantId = ctx.tenantId;
    return this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      DELETE FROM conversas_encerradas
      WHERE (${tenantId}::uuid IS NULL OR tenant_id = ${tenantId}::uuid) AND encerrada_em <= ${antesDe}::timestamptz`);
  }
}
