import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EQUIPE_UPP } from '../../../../compartilhado/domain/autoria';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import {
  type AgentesRepositorio,
  type AtualizacaoRascunho,
  type ConfiguracaoMotor,
  type FiltroListaAgentes,
  type LinhaListaAgente,
  type FiltroRevisaoRascunho,
  type NovaRevisaoRascunho,
  type NovaVersao,
  type NovoAgente,
  type ResumoVersao,
  type UsoDaBase,
} from '../../application/ports/agentes-repositorio.port';
import type { StatusAgente } from '../../domain/agente';
import type { ManifestoExecucao } from '../../domain/config-agente';
import { normalizarConfig } from '../../domain/config-padrao';
import type { VinculoBaseAgente } from '../../domain/hash';
import type { AgenteRegistro, RevisaoRascunhoRegistro, VersaoRegistro } from '../../domain/registros';

const json = (v: unknown) => v as Prisma.InputJsonValue;

const paraAgente = (a: Prisma.AgentGetPayload<object>): AgenteRegistro => ({
  id: a.id,
  tenantId: a.tenantId,
  profileId: a.profileId,
  nome: a.nome,
  status: a.status as StatusAgente,
  rascunho: normalizarConfig(a.rascunho),
  rascunhoHash: a.rascunhoHash,
  rascunhoAtualizadoEm: a.rascunhoAtualizadoEm,
  rascunhoOrigemVersaoId: a.rascunhoOrigemVersaoId,
  testeHash: a.testeHash,
  testeEm: a.testeEm,
  versaoPublicadaId: a.versaoPublicadaId,
  avisoBase: a.avisoBase,
  arquivadoEm: a.arquivadoEm,
  canalTipo: a.canalTipo,
  webhookId: a.webhookId,
  webhookGeradoEm: a.webhookGeradoEm,
  criadoPorId: a.criadoPorId,
  criadoEm: a.criadoEm,
  atualizadoEm: a.atualizadoEm,
});

const paraVersao = (v: Prisma.AgentVersionGetPayload<object>): VersaoRegistro => ({
  id: v.id,
  agentId: v.agentId,
  tenantId: v.tenantId,
  numero: v.numero,
  config: v.config,
  promptCompilado: v.promptCompilado,
  execucao: v.execucao as unknown as ManifestoExecucao,
  hash: v.hash,
  nota: v.nota,
  origem: v.origem,
  origemVersaoId: v.origemVersaoId,
  autorId: v.autorId,
  autorNome: v.autorNome,
  criadoEm: v.criadoEm,
});

/** Toda consulta repete `tenant_id = ctx.tenantId`: MASTER e UPP rodam em escopo global e o RLS sozinho não os limita. */
@Injectable()
export class AgentesPrismaRepository implements AgentesRepositorio, ConfiguracaoMotor {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Agentes ----------

  criar(ctx: ContextoAcesso, dados: NovoAgente, t: TransacaoCtx): Promise<AgenteRegistro> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) =>
      paraAgente(
        await tx.agent.create({
          data: {
            tenantId,
            profileId: dados.profileId,
            nome: dados.nome,
            status: 'RASCUNHO',
            rascunho: json(dados.rascunho),
            rascunhoHash: dados.rascunhoHash,
            criadoPorId: dados.criadoPorId,
          },
        }),
      ),
    );
  }

  obter(ctx: ContextoAcesso, agenteId: string, opcoes: { bloquear?: boolean }, t?: TransacaoCtx): Promise<AgenteRegistro | null> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      if (opcoes.bloquear) {
        const linhas = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id::text AS id FROM agents WHERE id = ${agenteId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
        if (!linhas.length) return null;
      }
      const a = await tx.agent.findFirst({ where: { id: agenteId, tenantId } });
      return a ? paraAgente(a) : null;
    });
  }

  async listar(ctx: ContextoAcesso, filtro: FiltroListaAgentes, t?: TransacaoCtx): Promise<{ itens: LinhaListaAgente[]; total: number }> {
    const tenantId = ctx.exigirTenant();
    const where: Prisma.AgentWhereInput = { tenantId };
    switch (filtro.estado) {
      case 'ARQUIVADO':
        where.arquivadoEm = { not: null };
        break;
      case 'RASCUNHO':
        where.arquivadoEm = null;
        where.status = 'RASCUNHO';
        break;
      case 'PUBLICADO':
        where.arquivadoEm = null;
        where.status = 'PUBLICADO';
        break;
      case 'TODOS':
        break;
      default:
        where.arquivadoEm = null;
    }
    if (filtro.busca) where.nome = { contains: filtro.busca, mode: 'insensitive' };
    return this.prisma.executar(ctx, t, async (tx) => {
      const [total, linhas] = await Promise.all([
        tx.agent.count({ where }),
        tx.agent.findMany({
          where,
          orderBy: [{ atualizadoEm: 'desc' }, { id: 'asc' }],
          skip: (filtro.pagina - 1) * filtro.porPagina,
          take: filtro.porPagina,
          include: { versaoPublicada: { select: { numero: true, criadoEm: true, autorNome: true, config: true } } },
        }),
      ]);
      const itens = linhas.map((l): LinhaListaAgente => {
        const { versaoPublicada, ...agente } = l;
        const meta = (versaoPublicada?.config as { meta?: { rascunhoHash?: unknown } } | null)?.meta;
        return {
          agente: paraAgente(agente),
          versao: versaoPublicada
            ? {
                numero: versaoPublicada.numero,
                criadoEm: versaoPublicada.criadoEm,
                autorNome: versaoPublicada.autorNome,
                rascunhoHash: typeof meta?.rascunhoHash === 'string' ? meta.rascunhoHash : null,
              }
            : null,
        };
      });
      return { itens, total };
    });
  }

  async atualizarRascunho(ctx: ContextoAcesso, agenteId: string, dados: AtualizacaoRascunho, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    const data: Prisma.AgentUpdateManyMutationInput = { rascunhoHash: dados.rascunhoHash, rascunhoAtualizadoEm: new Date() };
    if (dados.rascunho) data.rascunho = json(dados.rascunho);
    if (dados.nome !== undefined) data.nome = dados.nome;
    if (dados.rascunhoOrigemVersaoId !== undefined) data.rascunhoOrigemVersaoId = dados.rascunhoOrigemVersaoId;
    if (dados.testeHash === null) {
      data.testeHash = null;
      data.testeEm = null;
    }
    if (dados.avisoBase !== undefined) data.avisoBase = dados.avisoBase;
    await this.prisma.executar(ctx, t, (tx) => tx.agent.updateMany({ where: { id: agenteId, tenantId }, data }));
  }

  async definirAvisoBase(ctx: ContextoAcesso, agenteId: string, aviso: string | null, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.agent.updateMany({ where: { id: agenteId, tenantId }, data: { avisoBase: aviso } }));
  }

  async definirStatus(
    ctx: ContextoAcesso,
    agenteId: string,
    dados: { status: StatusAgente; arquivadoEm: Date | null },
    t: TransacaoCtx,
  ): Promise<void> {
    const tenantId = ctx.exigirTenant();
    const data: Prisma.AgentUpdateManyMutationInput = { status: dados.status, arquivadoEm: dados.arquivadoEm };
    await this.prisma.executar(ctx, t, (tx) => tx.agent.updateMany({ where: { id: agenteId, tenantId }, data }));
  }

  async gravarWebhook(
    ctx: ContextoAcesso,
    agenteId: string,
    dados: { webhookId?: string; webhookGeradoEm?: Date; canalTipo?: string },
    t: TransacaoCtx,
  ): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.agent.updateMany({ where: { id: agenteId, tenantId }, data: dados }));
  }

  async limparWebhook(ctx: ContextoAcesso, agenteId: string, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) =>
      tx.agent.updateMany({ where: { id: agenteId, tenantId }, data: { webhookId: null, webhookGeradoEm: null } }),
    );
  }

  async listarComWebhook(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<AgenteRegistro[]> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.agent.findMany({ where: { tenantId, arquivadoEm: null }, orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }] }),
    );
    return linhas.map(paraAgente);
  }

  async registrarTeste(ctx: ContextoAcesso, agenteId: string, identidade: string, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) =>
      tx.agent.updateMany({ where: { id: agenteId, tenantId }, data: { testeHash: identidade, testeEm: new Date() } }),
    );
  }

  // ---------- Vínculos de base ----------

  async obterVinculos(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<VinculoBaseAgente[]> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentKnowledgeLink.findMany({ where: { agentId: agenteId, tenantId }, orderBy: { baseId: 'asc' } }),
    );
    return linhas.map((l) => ({ baseId: l.baseId, revisaoId: l.revisaoId }));
  }

  async substituirVinculos(ctx: ContextoAcesso, agenteId: string, vinculos: VinculoBaseAgente[], t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, async (tx) => {
      await tx.agentKnowledgeLink.deleteMany({ where: { agentId: agenteId, tenantId } });
      if (vinculos.length) {
        await tx.agentKnowledgeLink.createMany({
          data: vinculos.map((v) => ({ tenantId, agentId: agenteId, baseId: v.baseId, revisaoId: v.revisaoId })),
        });
      }
    });
  }

  async agentesDaBase(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<Array<{ agenteId: string; nome: string }>> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.agentKnowledgeLink.findMany({ where: { tenantId, baseId, agent: { arquivadoEm: null } }, select: { agentId: true, agent: { select: { nome: true } } } }),
    );
    return linhas.map((l) => ({ agenteId: l.agentId, nome: l.agent.nome }));
  }

  async usoDaBase(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<UsoDaBase[]> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.executar(ctx, t, (tx) => tx.$queryRaw<
      Array<{ id: string; nome: string; profile_id: string; status: string; versao_id: string | null; no_rascunho: string | null; publicada: string | null }>
    >`
      SELECT a.id::text AS id, a.nome, a.profile_id::text AS profile_id, a.status::text AS status, v.id::text AS versao_id,
             l.revisao_id::text AS no_rascunho,
             (SELECT b ->> 'revisaoId' FROM jsonb_array_elements(coalesce(v.config #> '{conhecimento,bases}', '[]'::jsonb)) b WHERE b ->> 'baseId' = ${baseId} LIMIT 1) AS publicada
      FROM agents a
      LEFT JOIN agent_knowledge_links l ON l.agent_id = a.id AND l.tenant_id = a.tenant_id AND l.base_id = ${baseId}::uuid
      LEFT JOIN agent_versions v ON v.id = a.versao_publicada_id AND v.tenant_id = a.tenant_id
      WHERE a.tenant_id = ${tenantId}::uuid
      ORDER BY lower(a.nome), a.id`);
    return linhas.map((l) => ({
      agenteId: l.id,
      nome: l.nome,
      profileId: l.profile_id,
      status: l.status as StatusAgente,
      versaoPublicadaId: l.versao_id,
      revisaoNoRascunho: l.no_rascunho,
      revisaoPublicada: l.publicada,
    }));
  }

  async contarAgentesPorBase(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<Array<{ baseId: string; agentes: number }>> {
    const tenantId = ctx.exigirTenant();
    // O UNION tira a repetição de quem usa a base no rascunho e na publicada. As duas metades seguem as mesmas junções de `usoDaBase`.
    return this.prisma.executar(ctx, t, (tx) => tx.$queryRaw<Array<{ baseId: string; agentes: number }>>`
      SELECT u.base_id AS "baseId", count(*)::int AS agentes
      FROM (
        SELECT a.id, l.base_id::text AS base_id
        FROM agents a
        JOIN agent_knowledge_links l ON l.agent_id = a.id AND l.tenant_id = a.tenant_id
        WHERE a.tenant_id = ${tenantId}::uuid AND a.status <> 'ARQUIVADO'
        UNION
        SELECT a.id, b ->> 'baseId'
        FROM agents a
        JOIN agent_versions v ON v.id = a.versao_publicada_id AND v.tenant_id = a.tenant_id
        CROSS JOIN LATERAL jsonb_array_elements(coalesce(v.config #> '{conhecimento,bases}', '[]'::jsonb)) b
        WHERE a.tenant_id = ${tenantId}::uuid AND a.status <> 'ARQUIVADO' AND b ->> 'baseId' IS NOT NULL AND b ->> 'revisaoId' IS NOT NULL
      ) u
      GROUP BY u.base_id
      ORDER BY u.base_id`);
  }

  async travarAgentes(ctx: ContextoAcesso, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) => tx.$queryRaw`SELECT id FROM agents WHERE tenant_id = ${tenantId}::uuid ORDER BY id FOR UPDATE`);
  }

  // ---------- Revisões do rascunho ----------

  async inserirRevisaoRascunho(ctx: ContextoAcesso, agenteId: string, dados: NovaRevisaoRascunho, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) =>
      tx.draftRevision.createMany({
        data: [
          {
            agentId: agenteId,
            tenantId,
            config: json(dados.config),
            motivo: dados.motivo,
            restauradaVersaoId: dados.restauradaVersaoId ?? null,
            autorId: dados.autorId,
            autorNome: dados.autorNome,
          },
        ],
      }),
    );
  }

  contarRevisoesRascunho(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<number> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, (tx) => tx.draftRevision.count({ where: { agentId: agenteId, tenantId } }));
  }

  ultimaRevisaoRascunho(ctx: ContextoAcesso, agenteId: string, { origem, motivo }: FiltroRevisaoRascunho, t?: TransacaoCtx): Promise<Pick<RevisaoRascunhoRegistro, 'autorNome' | 'criadoEm'> | null> {
    const tenantId = ctx.exigirTenant();
    const autorNome = origem === 'EQUIPE_UPP' ? EQUIPE_UPP : origem === 'CLIENTE' ? { not: EQUIPE_UPP } : undefined;
    return this.prisma.executar(ctx, t, (tx) =>
      tx.draftRevision.findFirst({
        where: { agentId: agenteId, tenantId, motivo, autorNome },
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        select: { autorNome: true, criadoEm: true },
      }),
    );
  }

  async listarRevisoesRascunho(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<RevisaoRascunhoRegistro[]> {
    const tenantId = ctx.exigirTenant();
    const linhas = await this.prisma.executar(ctx, t, (tx) =>
      tx.draftRevision.findMany({
        where: { agentId: agenteId, tenantId },
        orderBy: [{ criadoEm: 'asc' }, { id: 'asc' }],
        select: { id: true, motivo: true, restauradaVersaoId: true, autorId: true, autorNome: true, criadoEm: true },
      }),
    );
    return linhas.map((l, i) => ({ ...l, numero: i + 1 }));
  }

  // ---------- Versões ----------

  async proximoNumeroVersao(ctx: ContextoAcesso, agenteId: string, t: TransacaoCtx): Promise<number> {
    const tenantId = ctx.exigirTenant();
    const r = await this.prisma.executar(ctx, t, (tx) => tx.agentVersion.aggregate({ where: { agentId: agenteId, tenantId }, _max: { numero: true } }));
    return (r._max.numero ?? 0) + 1;
  }

  criarVersao(ctx: ContextoAcesso, agenteId: string, dados: NovaVersao, t: TransacaoCtx): Promise<VersaoRegistro> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) =>
      paraVersao(
        await tx.agentVersion.create({
          data: {
            agentId: agenteId,
            tenantId,
            numero: dados.numero,
            config: json(dados.config),
            promptCompilado: dados.promptCompilado,
            execucao: json(dados.execucao),
            hash: dados.hash,
            nota: dados.nota,
            origem: dados.origem,
            origemVersaoId: dados.origemVersaoId ?? null,
            autorId: dados.autorId,
            autorNome: dados.autorNome,
          },
        }),
      ),
    );
  }

  async definirVersaoPublicada(ctx: ContextoAcesso, agenteId: string, versaoId: string, t: TransacaoCtx): Promise<void> {
    const tenantId = ctx.exigirTenant();
    await this.prisma.executar(ctx, t, (tx) =>
      tx.agent.updateMany({ where: { id: agenteId, tenantId }, data: { versaoPublicadaId: versaoId, status: 'PUBLICADO', avisoBase: null } }),
    );
  }

  async obterVersaoPorNumero(ctx: ContextoAcesso, agenteId: string, numero: number, t?: TransacaoCtx): Promise<VersaoRegistro | null> {
    const tenantId = ctx.exigirTenant();
    const v = await this.prisma.executar(ctx, t, (tx) => tx.agentVersion.findFirst({ where: { agentId: agenteId, tenantId, numero } }));
    return v ? paraVersao(v) : null;
  }

  async obterVersaoPorId(ctx: ContextoAcesso, versaoId: string, t?: TransacaoCtx): Promise<VersaoRegistro | null> {
    const tenantId = ctx.exigirTenant();
    const v = await this.prisma.executar(ctx, t, (tx) => tx.agentVersion.findFirst({ where: { id: versaoId, tenantId } }));
    return v ? paraVersao(v) : null;
  }

  listarVersoes(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<ResumoVersao[]> {
    const tenantId = ctx.exigirTenant();
    // `publicadaComConflito` vem da marca congelada em `config.meta` (DEV-364); a config inteira não sai do banco só para isso.
    return this.prisma.executar(ctx, t, (tx) =>
      tx.$queryRaw<ResumoVersao[]>`
        SELECT id::text AS id, numero, autor_nome AS "autorNome", criado_em AS "criadoEm", nota, origem, hash,
               COALESCE((config #>> '{meta,conflitoConfirmado}') = 'true', false) AS "publicadaComConflito"
          FROM agent_versions
         WHERE agent_id = ${agenteId}::uuid AND tenant_id = ${tenantId}::uuid
         ORDER BY numero DESC`,
    );
  }

  // ---------- Consultas de outros módulos ----------

  /** Resolução do webhook público: roda em escopo global de sistema e NÃO filtra por tenant (o id é o segredo de endereço). */
  async obterPorWebhook(ctx: ContextoAcesso, webhookId: string, t?: TransacaoCtx): Promise<AgenteRegistro | null> {
    const a = await this.prisma.executar(ctx, t, (tx) => tx.agent.findUnique({ where: { webhookId } }));
    return a ? paraAgente(a) : null;
  }

  async provedorEmUso(ctx: ContextoAcesso, provedorId: string): Promise<boolean> {
    // Conta cliente (escopo de tenant): só os agentes da própria empresa. Conta Upp (global): todas as empresas.
    const tenantId = ctx.escopo === 'tenant' ? ctx.exigirTenant() : null;
    const linhas = await this.prisma.executar(ctx, undefined, (tx) => tx.$queryRaw<Array<{ existe: boolean }>>`
      SELECT (
        EXISTS (SELECT 1 FROM agents a WHERE a.arquivado_em IS NULL AND a.rascunho #>> '{ia,provedorId}' = ${provedorId} AND (${tenantId}::uuid IS NULL OR a.tenant_id = ${tenantId}::uuid))
        OR EXISTS (
          SELECT 1 FROM agents a JOIN agent_versions v ON v.id = a.versao_publicada_id
          WHERE v.execucao ->> 'provedor_id' = ${provedorId} AND (${tenantId}::uuid IS NULL OR a.tenant_id = ${tenantId}::uuid)
        )
      ) AS existe`);
    return linhas[0]?.existe === true;
  }

  // ---------- Configuração do motor ----------

  async tempoLimiteS(ctx: ContextoAcesso): Promise<number> {
    // Dentro de executar(ctx): com RLS em settings, a leitura fora do contexto voltaria vazia e cairia sempre no padrão.
    const s = await this.prisma.executar(ctx, undefined, (tx) => tx.setting.findUnique({ where: { chave: 'motor.tempo_limite_s' } }));
    const n = Number(s?.valor);
    return Number.isFinite(n) && n >= 1 && n <= 600 ? Math.floor(n) : 60;
  }
}
