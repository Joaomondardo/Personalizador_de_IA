import { Injectable } from '@nestjs/common';
import { Prisma, type Provider } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type {
  AlteracaoProvedor,
  NovoProvedor,
  ProvedoresRepositorio,
} from '../../application/ports/provedores-repositorio.port';
import type { ModeloProvedor, ProvedorArmazenado, TipoProvedor } from '../../domain/provedor';
import { lerTabelaFaixas } from '../../domain/services/faixas';

function lerModelos(json: Prisma.JsonValue): ModeloProvedor[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const m = item as Record<string, unknown>;
    if (typeof m.id !== 'string' || typeof m.nome !== 'string') return [];
    const esforcos = Array.isArray(m.esforcos) ? m.esforcos.filter((e): e is string => typeof e === 'string') : [];
    const custo = m.custo === 'baixo' || m.custo === 'medio' || m.custo === 'alto' ? m.custo : null;
    return [{ id: m.id, nome: m.nome, raciocinio: m.raciocinio === true, esforcos, formatacao: m.formatacao === true, oferecer: m.oferecer === true, bomPara: typeof m.bomPara === 'string' ? m.bomPara : '', custo }];
  });
}

function paraDominio(p: Provider): ProvedorArmazenado {
  return {
    id: p.id,
    tenantId: p.tenantId,
    nome: p.nome,
    tipo: p.tipo as TipoProvedor,
    ativo: p.ativo,
    credencialCifrada: p.credencialCifrada,
    credencialFinal: p.credencialFinal,
    modelos: lerModelos(p.modelos),
    faixas: lerTabelaFaixas(p.faixas),
    urlPrecos: p.urlPrecos,
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
}

/**
 * Visibilidade por escopo, explícita (além da RLS): a conta cliente (escopo de tenant) enxerga os
 * provedores da empresa e os da Upp (`tenant_id IS NULL`); a conta Upp (escopo global) só os globais,
 * nunca os de uma empresa.
 */
function visiveis(ctx: ContextoAcesso): Prisma.ProviderWhereInput {
  return ctx.escopo === 'tenant' ? { OR: [{ tenantId: null }, { tenantId: ctx.exigirTenant() }] } : { tenantId: null };
}

@Injectable()
export class ProvedoresPrismaRepository implements ProvedoresRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async listar(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorArmazenado[]> {
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.provider.findMany({ where: visiveis(ctx), orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] }),
    );
    return linhas.map(paraDominio);
  }

  async listarAtivos(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<ProvedorArmazenado[]> {
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.provider.findMany({ where: { ativo: true, ...visiveis(ctx) }, orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] }),
    );
    return linhas.map(paraDominio);
  }

  async obter(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<ProvedorArmazenado | null> {
    const p = await this.prisma.executar(ctx, t, (tx) => tx.provider.findFirst({ where: { id, ...visiveis(ctx) } }));
    return p ? paraDominio(p) : null;
  }

  async criar(ctx: ContextoAcesso, dados: NovoProvedor, t?: TransacaoCtx): Promise<ProvedorArmazenado> {
    const p = await this.prisma.executar(ctx, t, (tx) =>
      tx.provider.create({
        data: {
          // Conta Upp (escopo global) cria provedor global; conta cliente cria o da própria empresa.
          tenantId: ctx.escopo === 'tenant' ? ctx.exigirTenant() : null,
          nome: dados.nome,
          tipo: dados.tipo,
          credencialCifrada: dados.credencialCifrada,
          credencialFinal: dados.credencialFinal,
          modelos: dados.modelos as unknown as Prisma.InputJsonValue,
          faixas: dados.faixas === null ? Prisma.DbNull : (dados.faixas as unknown as Prisma.InputJsonValue),
          urlPrecos: dados.urlPrecos,
        },
      }),
    );
    return paraDominio(p);
  }

  async atualizar(
    ctx: ContextoAcesso,
    id: string,
    dados: AlteracaoProvedor,
    t?: TransacaoCtx,
  ): Promise<ProvedorArmazenado | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const existe = await tx.provider.findFirst({ where: { id, ...visiveis(ctx) }, select: { id: true } });
      if (!existe) return null;
      const p = await tx.provider.update({
        where: { id },
        data: {
          nome: dados.nome,
          ativo: dados.ativo,
          credencialCifrada: dados.credencialCifrada,
          credencialFinal: dados.credencialFinal,
          modelos: dados.modelos as unknown as Prisma.InputJsonValue | undefined,
          faixas: dados.faixas === undefined ? undefined : dados.faixas === null ? Prisma.DbNull : (dados.faixas as unknown as Prisma.InputJsonValue),
          urlPrecos: dados.urlPrecos,
        },
      });
      return paraDominio(p);
    });
  }
}
