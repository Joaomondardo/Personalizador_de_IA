import { Injectable } from '@nestjs/common';
import type { Skill } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ehHabilidadeRetirada } from '../../../../compartilhado/domain/config-acoes';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { AlteracaoHabilidade, HabilidadesRepositorio } from '../../application/ports/habilidades-repositorio.port';
import type { Habilidade, HabilidadeDaEmpresa, TipoHabilidade } from '../../domain/habilidade';

function paraDominio(s: Skill): Habilidade {
  return {
    chave: s.chave,
    nome: s.nome,
    descricao: s.descricao,
    tipo: s.tipo as TipoHabilidade,
    fase: s.fase === 2 ? 2 : 1,
    implementada: s.implementada,
    habilitada: s.habilitada,
    ordem: s.ordem,
  };
}

/** Habilidade retirada continua na tabela (versões publicadas e `tenant_skills` apontam para ela), mas nunca sai nas listagens. */
const visivel = (s: Skill): boolean => !ehHabilidadeRetirada(s.chave);

// `skills` é global (sem tenant_id): o catálogo é da Upp e não passa por filtro de empresa.
@Injectable()
export class HabilidadesPrismaRepository implements HabilidadesRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async listar(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<Habilidade[]> {
    const linhas = await this.prisma.executar(ctx, t, (tx) => tx.skill.findMany({ orderBy: [{ ordem: 'asc' }, { chave: 'asc' }] }));
    const catalogo = linhas.filter(visivel).map(paraDominio);
    if (ctx.escopo !== 'tenant' || !ctx.tenantId) return catalogo;
    const desligadas = await this.desligadasDaEmpresa(ctx, ctx.tenantId, t);
    return catalogo.map((h) => ({ ...h, habilitada: h.habilitada && !desligadas.has(h.chave) }));
  }

  async listarDaEmpresa(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<HabilidadeDaEmpresa[]> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.executar(ctx, t, (tx) => tx.skill.findMany({ orderBy: [{ ordem: 'asc' }, { chave: 'asc' }] }));
    const desligadas = await this.desligadasDaEmpresa(ctx, tenantId, t);
    return linhas.filter(visivel).map((s) => {
      const h = paraDominio(s);
      const habilitadaNaEmpresa = !desligadas.has(s.chave);
      return {
        chave: h.chave,
        nome: h.nome,
        descricao: h.descricao,
        tipo: h.tipo,
        fase: h.fase,
        ordem: h.ordem,
        implementada: h.implementada,
        liberadaPelaUpp: h.habilitada,
        habilitadaNaEmpresa,
        efetiva: h.implementada && h.habilitada && habilitadaNaEmpresa,
      };
    });
  }

  async definirDaEmpresa(ctx: ContextoAcesso, chave: string, habilitada: boolean, t?: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) =>
      tx.tenantSkill.upsert({
        where: { tenantId_skillChave: { tenantId, skillChave: chave } },
        create: { tenantId, skillChave: chave, habilitada },
        update: { habilitada },
      }),
    );
  }

  private async desligadasDaEmpresa(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<Set<string>> {
    const linhas = await this.prisma.executar(ctx, t, (tx) => tx.tenantSkill.findMany({ where: { tenantId, habilitada: false }, select: { skillChave: true } }));
    return new Set(linhas.map((l) => l.skillChave));
  }

  async obter(ctx: ContextoAcesso, chave: string, t?: TransacaoCtx): Promise<Habilidade | null> {
    const s = await this.prisma.executar(ctx, t, (tx) => tx.skill.findUnique({ where: { chave } }));
    return s ? paraDominio(s) : null;
  }

  async atualizar(ctx: ContextoAcesso, chave: string, alteracao: AlteracaoHabilidade, t?: TransacaoCtx): Promise<Habilidade | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const existe = await tx.skill.findUnique({ where: { chave }, select: { chave: true } });
      if (!existe) return null;
      const s = await tx.skill.update({
        where: { chave },
        data: { habilitada: alteracao.habilitada, nome: alteracao.nome, descricao: alteracao.descricao },
      });
      return paraDominio(s);
    });
  }
}
