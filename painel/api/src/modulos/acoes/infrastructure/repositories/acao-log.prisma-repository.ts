import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type {
  AcaoLogRepositorio,
  ChaveAcao,
  FiltroActionLogs,
  NovoRegistroAcao,
  PaginaActionLogs,
} from '../../application/ports/acao-log-repositorio.port';
import type { RegistroAcao } from '../../domain/acao';

type Linha = Prisma.ActionLogGetPayload<object>;

const paraModo = (m: 'producao' | 'teste') => (m === 'teste' ? ('TESTE' as const) : ('PRODUCAO' as const));

const paraRegistro = (l: Linha): RegistroAcao => ({
  id: l.id,
  tenantId: l.tenantId,
  agenteId: l.agentId,
  snapshotId: l.snapshotId,
  modo: l.modo === 'TESTE' ? 'teste' : 'producao',
  conversaId: l.conversaId,
  acao: l.acao,
  simulada: l.simulada,
  sucesso: l.sucesso,
  detalhe: l.detalhe,
  requestId: l.requestId,
  criadoEm: l.criadoEm,
});

const codificarCursor = (criadoEm: Date, id: string) => Buffer.from(`${criadoEm.toISOString()}|${id}`).toString('base64url');

function decodificarCursor(cursor: string): { criadoEm: Date; id: string } | null {
  const [data, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const criadoEm = data ? new Date(data) : null;
  return criadoEm && !Number.isNaN(criadoEm.getTime()) && id && /^[0-9a-f-]{36}$/i.test(id) ? { criadoEm, id } : null;
}

@Injectable()
export class AcaoLogPrismaRepository implements AcaoLogRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async inserir(ctx: ContextoAcesso, r: NovoRegistroAcao, t?: TransacaoCtx): Promise<boolean> {
    return this.prisma.executar(ctx, t, async (tx) => {
      // createMany: INSERT sem RETURNING; a tabela é só de inserção. `skipDuplicates` = ON CONFLICT DO NOTHING:
      // o índice único `action_logs_idempotencia` decide quem gravou primeiro.
      const r2 = await tx.actionLog.createMany({
        skipDuplicates: true,
        data: [
          {
            tenantId: r.tenantId,
            agentId: r.agenteId,
            snapshotId: r.snapshotId,
            modo: paraModo(r.modo),
            conversaId: r.conversaId,
            acao: r.acao,
            simulada: r.simulada,
            sucesso: r.sucesso,
            detalhe: r.detalhe,
            requestId: r.requestId,
          },
        ],
      });
      return r2.count > 0;
    });
  }

  async buscarPorChave(ctx: ContextoAcesso, c: ChaveAcao, t?: TransacaoCtx): Promise<RegistroAcao | null> {
    const l = await this.prisma.executar(ctx, t, (tx) =>
      tx.actionLog.findFirst({
        where: { tenantId: c.tenantId, snapshotId: c.snapshotId, conversaId: c.conversaId, acao: c.acao, requestId: c.requestId },
        orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
      }),
    );
    return l ? paraRegistro(l) : null;
  }

  async listarPorRequestId(ctx: ContextoAcesso, tenantId: string, requestId: string, t?: TransacaoCtx): Promise<RegistroAcao[]> {
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.actionLog.findMany({ where: { tenantId, requestId }, orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] }),
    );
    return linhas.map(paraRegistro);
  }

  async listar(ctx: ContextoAcesso, tenantId: string, filtro: FiltroActionLogs, limite: number, cursor?: string): Promise<PaginaActionLogs> {
    const c = cursor ? decodificarCursor(cursor) : null;
    const linhas = await this.prisma.executar(ctx, undefined, (tx) =>
      tx.actionLog.findMany({
        where: {
          tenantId,
          ...(filtro.agenteId ? { agentId: filtro.agenteId } : {}),
          ...(filtro.conversaId ? { conversaId: filtro.conversaId } : {}),
          ...(c ? { OR: [{ criadoEm: { lt: c.criadoEm } }, { criadoEm: c.criadoEm, id: { lt: c.id } }] } : {}),
        },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: limite + 1,
      }),
    );
    const pagina = linhas.slice(0, limite);
    const ultimo = pagina[pagina.length - 1];
    return {
      itens: pagina.map(paraRegistro),
      proximoCursor: linhas.length > limite && ultimo ? codificarCursor(ultimo.criadoEm, ultimo.id) : null,
    };
  }
}
