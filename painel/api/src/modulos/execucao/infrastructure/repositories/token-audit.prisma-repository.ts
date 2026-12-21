import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { FiltroConsumoBanco, NovoTokenAudit, TokenAuditRepositorio } from '../../application/ports/token-audit-repositorio.port';

@Injectable()
export class TokenAuditPrismaRepository implements TokenAuditRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async registrar(ctx: ContextoAcesso, r: NovoTokenAudit, t?: TransacaoCtx): Promise<void> {
    await this.prisma.executar(ctx, t, async (tx) => {
      // createMany: INSERT sem RETURNING; a tabela é só de inserção.
      await tx.tokenAudit.createMany({
        data: [
          {
            tenantId: r.tenantId,
            agentId: r.agenteId,
            snapshotId: r.snapshotId,
            // Só vai ao INSERT quando não é o padrão: a linha de agente grava exatamente como antes.
            ...(r.origem && r.origem !== 'agente' ? { origem: r.origem } : {}),
            ...(r.baseId ? { baseId: r.baseId } : {}),
            ...(r.daUpp ? { daUpp: true } : {}),
            modo: r.modo === 'teste' ? 'TESTE' : 'PRODUCAO',
            modelo: r.modelo,
            tokensEntrada: r.tokensEntrada,
            tokensSaida: r.tokensSaida,
            // Só vai ao INSERT quando há valor: sem cache a linha grava exatamente como antes (o padrão da coluna é 0).
            ...(r.tokensEntradaCache ? { tokensEntradaCache: r.tokensEntradaCache } : {}),
            chamadasModelo: r.chamadasModelo,
            duracaoMs: r.duracaoMs,
            status: r.status,
            codigoFalha: r.codigoFalha,
            demonstracao: r.demonstracao,
            requestId: r.requestId,
          },
        ],
      });
    });
  }

  contarTesteDeBaseHoje(ctx: ContextoAcesso, tenantId: string): Promise<number> {
    return this.prisma.executar(ctx, undefined, async (tx) => {
      const [linha] = await tx.$queryRaw<Array<{ total: number }>>`
        SELECT count(*)::int AS total
        FROM token_audits
        WHERE tenant_id = ${tenantId}::uuid
          AND origem = 'teste_base'
          AND da_upp = ${ctx.ehUpp}
          AND coalesce(codigo_falha, '') NOT IN ('erro_interno', 'tempo_esgotado')
          AND criado_em >= date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'`;
      return linha?.total ?? 0;
    });
  }
}
