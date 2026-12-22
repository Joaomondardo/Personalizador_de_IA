import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type {
  ChecagemRegistro,
  ChecagensConflitoRepositorio,
  ConfirmacaoChecagem,
  NovaChecagem,
} from '../../application/ports/checagens-conflito-repositorio.port';
import type { MotivoNaoRodou, RespostaChecada } from '../../domain/services/checagem-conflito';

const paraRegistro = (c: Prisma.ChecagemConflitoGetPayload<object>): ChecagemRegistro => ({
  id: c.id,
  tenantId: c.tenantId,
  agentId: c.agentId,
  assinatura: c.assinatura,
  rascunhoHash: c.rascunhoHash,
  situacao: c.situacao,
  motivoNaoRodou: c.motivoNaoRodou as MotivoNaoRodou | null,
  modo: c.modo,
  modelo: c.modelo,
  versaoInstrucao: c.versaoInstrucao,
  resultado: c.resultado as RespostaChecada | null,
  tokensEntrada: c.tokensEntrada,
  tokensSaida: c.tokensSaida,
  duracaoMs: c.duracaoMs,
  provedorId: c.provedorId,
  confirmadoPorId: c.confirmadoPorId,
  confirmadoPorNome: c.confirmadoPorNome,
  confirmadoPorPapel: c.confirmadoPorPapel,
  confirmadoEm: c.confirmadoEm,
  versaoId: c.versaoId,
  criadoEm: c.criadoEm,
});

@Injectable()
export class ChecagensConflitoPrismaRepository implements ChecagensConflitoRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async obter(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<ChecagemRegistro | null> {
    const tenantId = ctx.exigirTenant();
    const c = await this.prisma.executar(ctx, t, (tx) => tx.checagemConflito.findFirst({ where: { id, tenantId } }));
    return c ? paraRegistro(c) : null;
  }

  async buscarFinal(ctx: ContextoAcesso, agenteId: string, assinatura: string, t?: TransacaoCtx): Promise<ChecagemRegistro | null> {
    const tenantId = ctx.exigirTenant();
    const c = await this.prisma.executar(ctx, t, (tx) =>
      tx.checagemConflito.findFirst({ where: { tenantId, agentId: agenteId, assinatura, situacao: { not: 'NAO_RODOU' } }, orderBy: { criadoEm: 'desc' } }),
    );
    return c ? paraRegistro(c) : null;
  }

  async registrar(ctx: ContextoAcesso, nova: NovaChecagem, t?: TransacaoCtx): Promise<ChecagemRegistro> {
    const tenantId = ctx.exigirTenant();
    const id = randomUUID();
    return this.prisma.executar(ctx, t, async (tx) => {
      // `skipDuplicates` vira ON CONFLICT DO NOTHING: duas checagens iguais ao mesmo tempo ficam uma só (índice único parcial, só em SQL).
      await tx.checagemConflito.createMany({
        data: [
          {
            id,
            tenantId,
            agentId: nova.agentId,
            assinatura: nova.assinatura,
            rascunhoHash: nova.rascunhoHash,
            situacao: nova.situacao,
            motivoNaoRodou: nova.motivoNaoRodou,
            modo: nova.modo,
            modelo: nova.modelo,
            versaoInstrucao: nova.versaoInstrucao,
            resultado: nova.resultado === null ? Prisma.DbNull : (nova.resultado as unknown as Prisma.InputJsonValue),
            tokensEntrada: nova.tokensEntrada,
            tokensSaida: nova.tokensSaida,
            duracaoMs: nova.duracaoMs,
            provedorId: nova.provedorId,
          },
        ],
        skipDuplicates: true,
      });
      const gravada = await tx.checagemConflito.findFirst({ where: { id, tenantId } });
      if (gravada) return paraRegistro(gravada);
      const existente = await tx.checagemConflito.findFirst({
        where: { tenantId, agentId: nova.agentId, assinatura: nova.assinatura, situacao: { not: 'NAO_RODOU' } },
        orderBy: { criadoEm: 'desc' },
      });
      if (!existente) throw new Error('checagem não gravada');
      return paraRegistro(existente);
    });
  }

  async definirVersao(ctx: ContextoAcesso, id: string, versaoId: string, confirmacao: ConfirmacaoChecagem | null, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) =>
      // Só a primeira publicação de uma checagem reaproveitada grava a versão e quem confirmou; as seguintes ficam na auditoria
      // (`agente.conflito_confirmado`), para a linha não passar a apontar outra versão que a da marca congelada.
      tx.checagemConflito.updateMany({
        where: { id, tenantId, versaoId: null },
        data: confirmacao
          ? { versaoId, confirmadoPorId: confirmacao.porId, confirmadoPorNome: confirmacao.porNome, confirmadoPorPapel: confirmacao.porPapel, confirmadoEm: new Date() }
          : { versaoId },
      }),
    );
  }
}
