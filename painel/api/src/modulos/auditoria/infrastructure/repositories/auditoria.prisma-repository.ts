import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import { redigir } from '../../../../compartilhado/domain/redigir';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { AuditoriaRepositorio } from '../../application/ports/auditoria-repositorio.port';
import {
  type AlvoAuditoria,
  codificarCursor,
  decodificarCursor,
  type EventoAuditoria,
  type FiltroAuditoria,
  type PaginaAuditoria,
} from '../../domain/auditoria';

function doAlvo(a: AlvoAuditoria): Prisma.AuditLogWhereInput {
  return {
    entidade: a.entidade,
    tipo: { in: [...a.tipos] },
    ...('daEntidade' in a.id ? { entidadeId: a.id.daEntidade } : { mudancas: { path: [a.id.emMudancas], equals: a.id.valor } }),
  };
}

@Injectable()
export class AuditoriaPrismaRepository implements AuditoriaRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async inserir(ctx: ContextoAcesso, evento: EventoAuditoria, t?: TransacaoCtx): Promise<void> {
    // createMany não usa RETURNING: o painel_app só tem SELECT de audit_logs em escopo global.
    await this.prisma.executar(ctx, t, (tx) =>
      tx.auditLog.createMany({
        data: [
          {
            tenantId: evento.tenantId === undefined ? ctx.tenantId : evento.tenantId,
            autorId: ctx.usuarioId,
            autorNome: ctx.usuarioNome,
            papel: ctx.papel,
            tipo: evento.tipo,
            entidade: evento.entidade ?? '',
            entidadeId: evento.entidadeId ?? '',
            resumo: evento.resumo ?? '',
            mudancas: evento.mudancas ? (redigir(evento.mudancas) as Prisma.InputJsonValue) : Prisma.DbNull,
            requestId: ctx.requestId,
          },
        ],
      }),
    );
  }

  listar(ctx: ContextoAcesso, filtro: FiltroAuditoria, limite: number, cursor?: string): Promise<PaginaAuditoria> {
    return this.prisma.comContexto(ctx, async (tx) => {
      const posicao = cursor ? decodificarCursor(cursor) : null;
      if (cursor && !posicao) throw new ErroValidacao('Cursor inválido.', [{ campo: 'cursor', mensagem: 'Cursor inválido.' }]);
      const e: Prisma.AuditLogWhereInput[] = [];
      if (filtro.usuarioId) e.push({ autorId: filtro.usuarioId });
      if (filtro.tenantId) e.push({ tenantId: filtro.tenantId });
      if (filtro.tipo) e.push({ tipo: { startsWith: filtro.tipo } });
      if (filtro.alvos) e.push({ OR: filtro.alvos.map(doAlvo) });
      if (filtro.desde) e.push({ criadoEm: { gte: filtro.desde } });
      if (filtro.ate) e.push({ criadoEm: { lte: filtro.ate } });
      if (posicao) {
        e.push({ OR: [{ criadoEm: { lt: posicao.criadoEm } }, { criadoEm: posicao.criadoEm, id: { lt: posicao.id } }] });
      }
      const linhas = await tx.auditLog.findMany({
        where: { AND: e },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        take: limite + 1,
      });
      const itens = linhas.slice(0, limite);
      const ultimo = itens[itens.length - 1];
      return {
        itens,
        proximoCursor: linhas.length > limite && ultimo ? codificarCursor(ultimo.criadoEm, ultimo.id) : null,
      };
    });
  }
}
