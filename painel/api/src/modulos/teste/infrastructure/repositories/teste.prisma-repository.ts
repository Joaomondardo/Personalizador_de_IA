import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type {
  NovoSnapshotTeste,
  SessaoTesteRegistro,
  SnapshotTesteRegistro,
  TesteRepositorio,
} from '../../application/ports/teste-repositorio.port';
import { CHAVE_COTA_DIARIA, COTA_DIARIA_PADRAO, COTA_DIARIA_UPP } from '../../domain/teste';
import { CHAVE_COTA_DIARIA_BASE, COTA_DIARIA_BASE_PADRAO, COTA_DIARIA_BASE_UPP } from '../../domain/teste-base';

interface LinhaSnapshot {
  id: string;
  tenant_id: string;
  agent_id: string;
  hash: string;
  config: unknown;
  execucao: unknown;
}

@Injectable()
export class TestePrismaRepository implements TesteRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  garantirSnapshot(ctx: ContextoAcesso, d: NovoSnapshotTeste, t?: TransacaoCtx): Promise<SnapshotTesteRegistro> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      // Tabela imutável: o mesmo (agente, hash) reaproveita a linha. $executeRaw evita RETURNING sob RLS.
      await tx.$executeRaw`
        INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao, criado_em)
        VALUES (${randomUUID()}::uuid, ${d.agenteId}::uuid, ${tenantId}::uuid, ${d.hash},
                ${JSON.stringify(d.config)}::jsonb, ${d.promptCompilado}, ${JSON.stringify(d.execucao)}::jsonb, now())
        ON CONFLICT (agent_id, hash) DO NOTHING`;
      const linhas = await tx.$queryRaw<LinhaSnapshot[]>`
        SELECT id::text AS id, tenant_id::text AS tenant_id, agent_id::text AS agent_id, hash, config, execucao
        FROM test_snapshots WHERE tenant_id = ${tenantId}::uuid AND agent_id = ${d.agenteId}::uuid AND hash = ${d.hash}`;
      const l = linhas[0];
      if (!l) throw new Error('Snapshot de teste não encontrado depois de gravar.');
      return this.paraRegistro(l);
    });
  }

  obterSnapshot(ctx: ContextoAcesso, snapshotId: string, t?: TransacaoCtx): Promise<SnapshotTesteRegistro | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const linhas = await tx.$queryRaw<LinhaSnapshot[]>`
        SELECT id::text AS id, tenant_id::text AS tenant_id, agent_id::text AS agent_id, hash, config, execucao
        FROM test_snapshots WHERE id = ${snapshotId}::uuid AND tenant_id = ${tenantId}::uuid`;
      return linhas[0] ? this.paraRegistro(linhas[0]) : null;
    });
  }

  sessaoAberta(ctx: ContextoAcesso, agenteId: string, usuarioId: string, t?: TransacaoCtx): Promise<SessaoTesteRegistro | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const s = await tx.testSession.findFirst({
        where: { tenantId, agentId: agenteId, userId: usuarioId, encerradaEm: null },
        orderBy: { iniciadaEm: 'desc' },
      });
      return s ? this.comHash(tx, tenantId, s) : null;
    });
  }

  obterSessaoAberta(ctx: ContextoAcesso, sessaoId: string, agenteId: string, usuarioId: string, t?: TransacaoCtx): Promise<SessaoTesteRegistro | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const s = await tx.testSession.findFirst({ where: { id: sessaoId, tenantId, agentId: agenteId, userId: usuarioId, encerradaEm: null } });
      return s ? this.comHash(tx, tenantId, s) : null;
    });
  }

  criarSessao(ctx: ContextoAcesso, d: { agenteId: string; usuarioId: string; snapshotId: string }, t?: TransacaoCtx): Promise<SessaoTesteRegistro> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const s = await tx.testSession.create({ data: { tenantId, agentId: d.agenteId, userId: d.usuarioId, snapshotId: d.snapshotId, daUpp: ctx.ehUpp } });
      return this.comHash(tx, tenantId, s);
    });
  }

  atualizarSessao(
    ctx: ContextoAcesso,
    sessaoId: string,
    d: { horarioSimulado: Date | null; contato?: { nome: string; telefone: string } },
    t?: TransacaoCtx,
  ): Promise<void> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      await tx.testSession.updateMany({
        where: { id: sessaoId, tenantId },
        data: { horarioSimulado: d.horarioSimulado, ...(d.contato ? { contatoNome: d.contato.nome, contatoTelefone: d.contato.telefone } : {}) },
      });
    });
  }

  async cotaDiariaMensagens(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<number> {
    if (ctx.ehUpp) return COTA_DIARIA_UPP;
    return this.prisma.executar(ctx, t, async (tx) => {
      const s = await tx.setting.findUnique({ where: { chave: CHAVE_COTA_DIARIA } });
      const v = typeof s?.valor === 'number' ? s.valor : typeof s?.valor === 'string' ? Number(s.valor) : NaN;
      return Number.isInteger(v) && v >= 0 ? v : COTA_DIARIA_PADRAO;
    });
  }

  async cotaDiariaPerguntasBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<number> {
    if (ctx.ehUpp) return COTA_DIARIA_BASE_UPP;
    return this.prisma.executar(ctx, t, async (tx) => {
      const s = await tx.setting.findUnique({ where: { chave: CHAVE_COTA_DIARIA_BASE } });
      const v = typeof s?.valor === 'number' ? s.valor : typeof s?.valor === 'string' ? Number(s.valor) : NaN;
      return Number.isInteger(v) && v >= 0 ? v : COTA_DIARIA_BASE_PADRAO;
    });
  }

  encerrarSessoes(ctx: ContextoAcesso, agenteId: string, usuarioId: string, t?: TransacaoCtx): Promise<string[]> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const abertas = await tx.testSession.findMany({ where: { tenantId, agentId: agenteId, userId: usuarioId, encerradaEm: null }, select: { id: true } });
      if (abertas.length) {
        await tx.testSession.updateMany({
          where: { tenantId, id: { in: abertas.map((a) => a.id) } },
          data: { encerradaEm: new Date() },
        });
      }
      return abertas.map((a) => a.id);
    });
  }

  private paraRegistro(l: LinhaSnapshot): SnapshotTesteRegistro {
    return { id: l.id, tenantId: l.tenant_id, agenteId: l.agent_id, hash: l.hash, config: l.config, execucao: l.execucao };
  }

  private async comHash(
    tx: Parameters<Parameters<PrismaService['comContexto']>[1]>[0],
    tenantId: string,
    s: { id: string; agentId: string; userId: string; snapshotId: string | null; horarioSimulado: Date | null; contatoNome: string; contatoTelefone: string },
  ): Promise<SessaoTesteRegistro> {
    let hash: string | null = null;
    if (s.snapshotId) {
      const snap = await tx.testSnapshot.findFirst({ where: { id: s.snapshotId, tenantId }, select: { hash: true } });
      hash = snap?.hash ?? null;
    }
    return {
      id: s.id,
      agenteId: s.agentId,
      usuarioId: s.userId,
      snapshotId: s.snapshotId,
      hashDoSnapshot: hash,
      horarioSimulado: s.horarioSimulado ? s.horarioSimulado.toISOString() : null,
      contato: { nome: s.contatoNome, telefone: s.contatoTelefone },
    };
  }
}
