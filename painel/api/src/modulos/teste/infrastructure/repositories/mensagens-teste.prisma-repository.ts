import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { ArmazemMensagens } from '../../application/ports/armazem-mensagens.port';
import type { AcaoTeste, DetalhesUpp, FonteTeste, MensagemTeste, PapelMensagemTeste } from '../../domain/teste';

const MAX_MENSAGENS = 400;

type Linha = Prisma.TestMessageGetPayload<object>;

const json = (v: unknown): Prisma.InputJsonValue | undefined => (v === undefined ? undefined : (v as Prisma.InputJsonValue));

function paraMensagem(l: Linha): MensagemTeste {
  return {
    id: l.id,
    papel: l.papel as PapelMensagemTeste,
    texto: l.texto,
    criadoEm: l.criadoEm.toISOString(),
    ...(l.status === 'ok' || l.status === 'falha' ? { status: l.status } : {}),
    ...(l.acoes ? { acoes: l.acoes as unknown as AcaoTeste[] } : {}),
    ...(l.fontes ? { fontes: l.fontes as unknown as FonteTeste[] } : {}),
    ...(l.detalhes ? { detalhes: l.detalhes as unknown as DetalhesUpp } : {}),
  };
}

@Injectable()
export class MensagensTestePrismaRepository implements ArmazemMensagens {
  constructor(private readonly prisma: PrismaService) {}

  listar(ctx: ContextoAcesso, sessaoId: string, t?: TransacaoCtx): Promise<MensagemTeste[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.testMessage.findMany({ where: { tenantId, sessaoId }, orderBy: { seq: 'desc' }, take: MAX_MENSAGENS });
      return linhas.reverse().map(paraMensagem);
    });
  }

  async adicionar(ctx: ContextoAcesso, sessaoId: string, m: MensagemTeste, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => this.inserir(tx, tenantId, sessaoId, m));
  }

  adicionarNaCota(ctx: ContextoAcesso, sessaoId: string, m: MensagemTeste, limiteDiario: number, t: TransacaoCtx): Promise<{ registrada: boolean; usadas: number }> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      // Mesma técnica do limite de agentes: trava transacional por empresa serializa contagem e inserção.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`cota-teste:${tenantId}`}::text, 0))`;
      const r = await tx.$queryRaw<Array<{ n: number }>>`
        SELECT count(*)::int AS n FROM test_messages m JOIN test_sessions s ON s.id = m.sessao_id
        WHERE m.tenant_id = ${tenantId}::uuid AND m.papel = 'usuario' AND s.da_upp = ${ctx.ehUpp}
          AND m.criado_em >= (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')`;
      const usadas = r[0]?.n ?? 0;
      if (usadas >= limiteDiario) return { registrada: false, usadas };
      await this.inserir(tx, tenantId, sessaoId, m);
      return { registrada: true, usadas: usadas + 1 };
    });
  }

  private async inserir(tx: Prisma.TransactionClient, tenantId: string, sessaoId: string, m: MensagemTeste): Promise<void> {
    // createMany: INSERT sem RETURNING (a tabela é só de inserção).
    await tx.testMessage.createMany({
      data: [
        {
          id: m.id,
          tenantId,
          sessaoId,
          papel: m.papel,
          texto: m.texto,
          status: m.status ?? null,
          acoes: json(m.acoes),
          fontes: json(m.fontes),
          detalhes: json(m.detalhes),
          criadoEm: new Date(m.criadoEm),
        },
      ],
    });
  }
}
