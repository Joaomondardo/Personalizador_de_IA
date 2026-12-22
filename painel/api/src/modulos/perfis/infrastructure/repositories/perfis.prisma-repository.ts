import { Injectable } from '@nestjs/common';
import { type AgentProfile, Prisma } from '@prisma/client';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { DisponibilidadePerfil, PerfisRepositorio } from '../../application/ports/perfis-repositorio.port';
import type { DefinicaoPerfil, NivelPermissao, PerfilCompleto, RegraProtegida } from '../../domain/perfil';
import { type ObjetivoCatalogo, lerCards, lerExigencias, lerPerguntas, lerSelos, normalizarObrigatorios } from '../../domain/catalogo';
import { lerQuandoUsar } from '../../domain/quando-usar';
import { normalizarNivel } from '../../domain/services/politica-campos';
import { CAMPOS_QUE_SAIRAM, LIMITES_QUE_SAIRAM } from '../../domain/campos';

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
  return ehRegistro(json) ? Object.fromEntries(Object.entries(json).filter(([k]) => !CAMPOS_QUE_SAIRAM.includes(k)).map(([k, v]) => [k, normalizarNivel(v)])) : {};
}

function lerPermissoes(json: Prisma.JsonValue): Record<string, NivelPermissao> {
  const niveis = lerNiveis(json);
  // `objetivo.descricao` saiu (Frente P) e `lerNiveis` o descarta; o nível dele ainda vale para quem não tem a folha nova.
  const antigo = ehRegistro(json) && 'objetivo.descricao' in json ? normalizarNivel((json as Record<string, unknown>)['objetivo.descricao']) : undefined;
  // Perfis gravados antes da DEV-364 não têm a folha `objetivo.id`: a escolha do objetivo herda o nível do texto do objetivo
  // (era a mesma pergunta). Sem isso, a escolha ficaria oculta em todos os perfis antigos.
  if (!('objetivo.id' in niveis) && antigo !== undefined) niveis['objetivo.id'] = antigo;
  // As respostas às perguntas do objetivo (Frente P) herdam o nível da escolha do objetivo nos perfis gravados antes da folha existir.
  if (!('objetivo.respostas' in niveis) && 'objetivo.id' in niveis) niveis['objetivo.respostas'] = niveis['objetivo.id']!;
  // As listas das Respostas padrão (Passo 2) herdam o nível de `regras.cliente` nos perfis gravados antes das folhas existirem (sem migração).
  for (const folha of ['regras.temasEvitar', 'regras.informacoesMencionar']) if (!(folha in niveis) && 'regras.cliente' in niveis) niveis[folha] = niveis['regras.cliente']!;
  return niveis;
}

function lerLimites(json: Prisma.JsonValue): Record<string, number> {
  return ehRegistro(json)
    ? Object.fromEntries(Object.entries(json).filter((e): e is [string, number] => typeof e[1] === 'number' && !LIMITES_QUE_SAIRAM.includes(e[0])))
    : {};
}

/** Padrões de perfis gravados antes da DEV-364 trazem `comportamento`: a seção saiu e é ignorada na leitura. */
function lerPadroes(json: Prisma.JsonValue): Record<string, unknown> {
  if (!ehRegistro(json)) return {};
  const { comportamento: _saiu, ...resto } = json as Record<string, unknown>;
  // `objetivo.descricao` saiu (Frente P): o padrão guardado, se vier, é ignorado (a migração 0005 move o texto para as regras do cliente).
  if (ehRegistro(resto.objetivo)) {
    const { descricao: _descricao, ...objetivo } = resto.objetivo as Record<string, unknown>;
    resto.objetivo = objetivo;
  }
  return resto;
}

/** Obrigatórios gravados antes da DEV-364 marcam o texto do objetivo; a marca passou para a escolha (`objetivo.id`). */
function lerObrigatorios(lista: string[]): string[] {
  return [...new Set(lista.map((c) => (c === 'objetivo.descricao' ? 'objetivo.id' : c)))];
}

const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function lerObjetivos(json: Prisma.JsonValue): ObjetivoCatalogo[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((o) =>
    ehRegistro(o) && typeof o.id === 'string' && typeof o.titulo === 'string'
      ? [{ id: o.id, titulo: o.titulo, descricao: typeof o.descricao === 'string' ? o.descricao : '', perguntas: lerPerguntas(o.perguntas, o.perguntasGuia), exemplos: textos(o.exemplos), ...(lerExigencias(o.exige).length > 0 ? { exige: lerExigencias(o.exige) } : {}) }]
      : [],
  );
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
    padroes: lerPadroes(p.padroes),
    permissoes: lerPermissoes(p.permissoes),
    habilidades: lerNiveis(p.habilidades),
    limites: lerLimites(p.limites),
    ativo: p.ativo,
    todasEmpresas: p.todasEmpresas,
    situacaoCatalogo: p.situacaoCatalogo,
    objetivos: lerObjetivos(p.objetivos),
    // Linha antiga ou gravada fora da API: os fixos valem do mesmo jeito.
    obrigatorios: normalizarObrigatorios(lerObrigatorios(textos(p.obrigatorios))),
    cardsBase: lerCards(p.cardsBase),
    selos: lerSelos(p.selos),
    quandoUsar: lerQuandoUsar(p.quandoUsar),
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
    ...(def.situacaoCatalogo !== undefined ? { situacaoCatalogo: def.situacaoCatalogo } : {}),
    ...(def.objetivos !== undefined ? { objetivos: def.objetivos as unknown as Prisma.InputJsonValue } : {}),
    ...(def.obrigatorios !== undefined ? { obrigatorios: def.obrigatorios as Prisma.InputJsonValue } : {}),
    ...(def.cardsBase !== undefined ? { cardsBase: def.cardsBase as unknown as Prisma.InputJsonValue } : {}),
    ...(def.selos !== undefined ? { selos: def.selos as Prisma.InputJsonValue } : {}),
    ...(def.quandoUsar !== undefined ? { quandoUsar: def.quandoUsar as Prisma.InputJsonValue } : {}),
  };
}

// `agent_profiles` é global (sem RLS): a disponibilidade por empresa é filtrada aqui, por
// `todas_empresas` ou pelo vínculo em `profile_tenants` (que o RLS já restringe ao tenant do cliente).
@Injectable()
export class PerfisPrismaRepository implements PerfisRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  /** `noCatalogo`: só os publicados no catálogo (lista do cliente e criação). Sem ele, também os em rascunho (agentes que já nasceram do modelo). */
  private disponivelPara(ctx: ContextoAcesso, noCatalogo = false): Prisma.AgentProfileWhereInput {
    return {
      ativo: true,
      ...(noCatalogo ? { situacaoCatalogo: 'PUBLICADO' as const } : {}),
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
        where: this.disponivelPara(ctx, true),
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

  async obterDisponivel(ctx: ContextoAcesso, id: string, t?: TransacaoCtx, opcoes: { noCatalogo?: boolean } = {}): Promise<PerfilCompleto | null> {
    const p = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentProfile.findFirst({ where: { id, ...this.disponivelPara(ctx, opcoes.noCatalogo) }, include: INCLUIR_EMPRESAS }),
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
