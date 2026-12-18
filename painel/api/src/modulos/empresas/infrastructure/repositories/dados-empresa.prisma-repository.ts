import { Injectable } from '@nestjs/common';
import type { EmpresaRascunho, EmpresaVersao, Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import { CAMPOS_DADOS_EMPRESA_V2, DADOS_EMPRESA_VAZIOS, type DadosEmpresa, type RascunhoEmpresa, type VersaoEmpresa } from '../../domain/dados-empresa';
import type { AutorRascunho, DadosEmpresaRepositorio, NovaVersaoEmpresa } from '../../domain/repositories/dados-empresa-repositorio';
import { hashDadosEmpresa } from '../../domain/services/rascunho-empresa';

function soOsSeis(origem: Record<string, unknown> | null | undefined): DadosEmpresa {
  const d: DadosEmpresa = { ...DADOS_EMPRESA_VAZIOS };
  for (const c of CAMPOS_DADOS_EMPRESA_V2) {
    const v = origem?.[c];
    if (typeof v === 'string') d[c] = v;
  }
  return d;
}

function paraRascunho(r: EmpresaRascunho): RascunhoEmpresa {
  return {
    tenantId: r.tenantId,
    dados: soOsSeis(r as unknown as Record<string, unknown>),
    hash: r.hash,
    revisao: r.revisao,
    atualizadoEm: r.atualizadoEm,
    atualizadoPorNome: r.atualizadoPorNome,
  };
}

function paraVersao(v: EmpresaVersao): VersaoEmpresa {
  return {
    id: v.id,
    tenantId: v.tenantId,
    numero: v.numero,
    dados: soOsSeis(v.dados as Record<string, unknown>),
    hash: v.hash,
    nota: v.nota,
    autorId: v.autorId,
    autorNome: v.autorNome,
    criadoEm: v.criadoEm,
  };
}

@Injectable()
export class DadosEmpresaPrismaRepository implements DadosEmpresaRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  obterRascunho(ctx: ContextoAcesso, tenantId: string, opcoes: { bloquear?: boolean } = {}, t?: TransacaoCtx): Promise<RascunhoEmpresa | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      if (opcoes.bloquear) {
        const linhas = await tx.$queryRaw<Array<{ tenant_id: string }>>`
          SELECT tenant_id::text AS tenant_id FROM empresa_rascunhos WHERE tenant_id = ${tenantId}::uuid FOR UPDATE`;
        if (!linhas.length) return null;
      }
      const r = await tx.empresaRascunho.findUnique({ where: { tenantId } });
      return r ? paraRascunho(r) : null;
    });
  }

  async criarRascunhoSeFaltar(ctx: ContextoAcesso, tenantId: string, dados: DadosEmpresa, t?: TransacaoCtx): Promise<void> {
    const seis = soOsSeis(dados);
    await this.prisma.executar(ctx, t, (tx) => tx.empresaRascunho.createMany({ data: [{ tenantId, ...seis, hash: hashDadosEmpresa(seis) }], skipDuplicates: true }));
  }

  gravarRascunho(ctx: ContextoAcesso, tenantId: string, dados: DadosEmpresa, revisaoBase: number, autor: AutorRascunho, t?: TransacaoCtx): Promise<RascunhoEmpresa | null> {
    const seis = soOsSeis(dados);
    return this.prisma.executar(ctx, t, async (tx) => {
      // Compara e grava numa instrução só: duas gravações com a mesma revisão nunca passam juntas.
      const { count } = await tx.empresaRascunho.updateMany({
        where: { tenantId, revisao: revisaoBase },
        data: {
          ...seis,
          hash: hashDadosEmpresa(seis),
          revisao: { increment: 1 },
          atualizadoEm: new Date(),
          atualizadoPorId: autor.id,
          atualizadoPorNome: autor.nome,
        },
      });
      if (count !== 1) return null;
      const r = await tx.empresaRascunho.findUnique({ where: { tenantId } });
      return r ? paraRascunho(r) : null;
    });
  }

  ultimaVersao(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<VersaoEmpresa | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const v = await tx.empresaVersao.findFirst({ where: { tenantId }, orderBy: { numero: 'desc' } });
      return v ? paraVersao(v) : null;
    });
  }

  listarVersoes(ctx: ContextoAcesso, tenantId: string): Promise<VersaoEmpresa[]> {
    return this.prisma.executar(ctx, undefined, async (tx) => {
      const linhas = await tx.empresaVersao.findMany({ where: { tenantId }, orderBy: { numero: 'desc' } });
      return linhas.map(paraVersao);
    });
  }

  obterVersao(ctx: ContextoAcesso, tenantId: string, numero: number, t?: TransacaoCtx): Promise<VersaoEmpresa | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const v = await tx.empresaVersao.findUnique({ where: { tenantId_numero: { tenantId, numero } } });
      return v ? paraVersao(v) : null;
    });
  }

  criarVersao(ctx: ContextoAcesso, nova: NovaVersaoEmpresa, t?: TransacaoCtx): Promise<VersaoEmpresa> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const v = await tx.empresaVersao.create({
        data: { ...nova, dados: soOsSeis(nova.dados) as unknown as Prisma.InputJsonObject },
      });
      return paraVersao(v);
    });
  }
}
