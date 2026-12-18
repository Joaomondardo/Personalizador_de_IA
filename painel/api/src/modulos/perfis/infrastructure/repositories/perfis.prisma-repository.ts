import { Injectable } from '@nestjs/common';
import { type AgentProfile, Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { DisponibilidadePerfil, PerfisRepositorio } from '../../application/ports/perfis-repositorio.port';
import type { DefinicaoPerfil, NivelPermissao, PerfilCompleto, RegraProtegida } from '../../domain/perfil';
import { semChavesRetiradas } from '../../../../compartilhado/domain/config-acoes';
import { padroesSemHabilidadesRetiradas } from '../../domain/services/habilidades-retiradas';
import { normalizarNivel } from '../../domain/services/politica-campos';

type LinhaPerfil = AgentProfile & { empresas: Array<{ tenantId: string }> };

const INCLUIR_EMPRESAS = { empresas: { select: { tenantId: true } } } as const;

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function lerRegras(json: Prisma.JsonValue): RegraProtegida[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r) =>
    ehRegistro(r) && typeof r.id === 'string' && typeof r.texto === 'string'
      ? [{ id: r.id, texto: r.texto, visivelCliente: r.visivelCliente === true }]
      : [],
  );
}

function lerNiveis(json: Prisma.JsonValue): Record<string, NivelPermissao> {
  return ehRegistro(json) ? Object.fromEntries(Object.entries(json).map(([k, v]) => [k, normalizarNivel(v)])) : {};
}

function lerLimites(json: Prisma.JsonValue): Record<string, number> {
  return ehRegistro(json)
    ? Object.fromEntries(Object.entries(json).filter((e): e is [string, number] => typeof e[1] === 'number'))
    : {};
}

function paraDominio(p: LinhaPerfil): PerfilCompleto {
  return {
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    funcao: p.funcao,
    metodo: p.metodo,
    idioma: p.idioma,
    regrasProtegidas: lerRegras(p.regrasProtegidas),
    padroes: ehRegistro(p.padroes) ? padroesSemHabilidadesRetiradas(p.padroes) : {},
    permissoes: lerNiveis(p.permissoes),
    habilidades: semChavesRetiradas(lerNiveis(p.habilidades)),
    limites: lerLimites(p.limites),
    ativo: p.ativo,
    todasEmpresas: p.todasEmpresas,
    tenantIds: p.empresas.map((e) => e.tenantId).sort(),
    criadoEm: p.criadoEm,
    atualizadoEm: p.atualizadoEm,
  };
}

function dadosJson(def: DefinicaoPerfil) {
  return {
    nome: def.nome,
    descricao: def.descricao,
    funcao: def.funcao,
    // Só grava quando veio: ausente preserva o valor (update) ou usa o padrão vazio (create).
    ...(def.metodo !== undefined ? { metodo: def.metodo } : {}),
    idioma: def.idioma,
    regrasProtegidas: def.regrasProtegidas as unknown as Prisma.InputJsonValue,
    padroes: def.padroes as Prisma.InputJsonValue,
    permissoes: def.permissoes as Prisma.InputJsonValue,
    habilidades: def.habilidades as Prisma.InputJsonValue,
    limites: def.limites as Prisma.InputJsonValue,
    ativo: def.ativo,
  };
}

// `agent_profiles` é global (sem RLS): a disponibilidade por empresa é filtrada aqui, por
// `todas_empresas` ou pelo vínculo em `profile_tenants` (que o RLS já restringe ao tenant do cliente).
@Injectable()
export class PerfisPrismaRepository implements PerfisRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  private disponivelPara(ctx: ContextoAcesso): Prisma.AgentProfileWhereInput {
    return {
      ativo: true,
      OR: ctx.tenantId
        ? [{ todasEmpresas: true }, { empresas: { some: { tenantId: ctx.tenantId } } }]
        : [{ todasEmpresas: true }],
    };
  }

  async listarTodos(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<PerfilCompleto[]> {
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentProfile.findMany({ include: INCLUIR_EMPRESAS, orderBy: [{ nome: 'asc' }, { id: 'asc' }] }),
    );
    return linhas.map(paraDominio);
  }

  async listarDisponiveis(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<PerfilCompleto[]> {
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentProfile.findMany({
        where: this.disponivelPara(ctx),
        include: INCLUIR_EMPRESAS,
        orderBy: [{ nome: 'asc' }, { id: 'asc' }],
      }),
    );
    return linhas.map(paraDominio);
  }

  async obterPorId(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<PerfilCompleto | null> {
    const p = await this.prisma.executar(ctx, t, (tx) => tx.agentProfile.findUnique({ where: { id }, include: INCLUIR_EMPRESAS }));
    return p ? paraDominio(p) : null;
  }

  async obterDisponivel(ctx: ContextoAcesso, id: string, t?: TransacaoCtx): Promise<PerfilCompleto | null> {
    const p = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentProfile.findFirst({ where: { id, ...this.disponivelPara(ctx) }, include: INCLUIR_EMPRESAS }),
    );
    return p ? paraDominio(p) : null;
  }

  async criar(ctx: ContextoAcesso, def: DefinicaoPerfil, t?: TransacaoCtx): Promise<PerfilCompleto> {
    const p = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentProfile.create({ data: { ...dadosJson(def), todasEmpresas: false }, include: INCLUIR_EMPRESAS }),
    );
    return paraDominio(p);
  }

  async atualizar(ctx: ContextoAcesso, id: string, def: DefinicaoPerfil, t?: TransacaoCtx): Promise<PerfilCompleto | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const existe = await tx.agentProfile.findUnique({ where: { id }, select: { id: true } });
      if (!existe) return null;
      return paraDominio(await tx.agentProfile.update({ where: { id }, data: dadosJson(def), include: INCLUIR_EMPRESAS }));
    });
  }

  async definirDisponibilidade(
    ctx: ContextoAcesso,
    id: string,
    disponibilidade: DisponibilidadePerfil,
    t?: TransacaoCtx,
  ): Promise<PerfilCompleto | null> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const existe = await tx.agentProfile.findUnique({ where: { id }, select: { id: true } });
      if (!existe) return null;
      await tx.agentProfile.update({ where: { id }, data: { todasEmpresas: disponibilidade.todasEmpresas } });
      // Vínculo de tabela de ligação: remover é DELETE e a escrita só vale em escopo global (migração 0003).
      await tx.profileTenant.deleteMany({ where: { profileId: id } });
      if (disponibilidade.tenantIds.length) {
        try {
          await tx.profileTenant.createMany({ data: disponibilidade.tenantIds.map((tenantId) => ({ profileId: id, tenantId })) });
        } catch (erro) {
          if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2003') {
            throw new ErroValidacao('Há empresas que não existem.', [{ campo: 'tenantIds', mensagem: 'Empresa não encontrada.' }]);
          }
          throw erro;
        }
      }
      const p = await tx.agentProfile.findUniqueOrThrow({ where: { id }, include: INCLUIR_EMPRESAS });
      return paraDominio(p);
    });
  }
}
