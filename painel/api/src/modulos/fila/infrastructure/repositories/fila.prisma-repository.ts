import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { FilaRepositorio } from '../../application/ports/fila-repositorio.port';
import {
  type EntradaJob,
  type FiltroRepasse,
  type GravacaoRepasse,
  type JobEnfileirado,
  type JobExpirado,
  type JobReivindicado,
  PRIORIDADE_PADRAO,
  type ResultadoCancelamento,
  type ResumoFilaAgente,
} from '../../domain/job';

interface LinhaJob {
  id: string;
  tenant_id: string;
  tipo: string;
  payload: Record<string, unknown>;
  tentativas: number;
  prioridade: number;
}

@Injectable()
export class FilaPrismaRepository implements FilaRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  inserir(ctx: ContextoAcesso, tenantId: string, entrada: EntradaJob, t?: TransacaoCtx): Promise<JobEnfileirado> {
    return this.prisma.executar(ctx, t, async (tx) => {
      const chave = entrada.chaveIdempotencia ?? null;
      const agenteId = entrada.agenteId ?? null;
      // A coluna agente_id só entra no INSERT quando há agente: jobs sem agente (conhecimento, teste) não dependem dela.
      const criados = agenteId
        ? await tx.$queryRaw<Array<{ id: string }>>`
          INSERT INTO jobs (id, tenant_id, tipo, payload, prioridade, executar_apos, chave_idempotencia, campos_sensiveis, agente_id, atualizado_em)
          VALUES (gen_random_uuid(), ${tenantId}::uuid, ${entrada.tipo}, ${JSON.stringify(entrada.payload)}::jsonb,
                  ${entrada.prioridade ?? PRIORIDADE_PADRAO}::int, ${entrada.executarApos ?? new Date()}::timestamptz,
                  ${chave}::text, ${entrada.camposSensiveis ?? []}::text[], ${agenteId}::uuid, now())
          ON CONFLICT (tenant_id, chave_idempotencia) DO NOTHING
          RETURNING id::text AS id`
        : await tx.$queryRaw<Array<{ id: string }>>`
          INSERT INTO jobs (id, tenant_id, tipo, payload, prioridade, executar_apos, chave_idempotencia, campos_sensiveis, atualizado_em)
          VALUES (gen_random_uuid(), ${tenantId}::uuid, ${entrada.tipo}, ${JSON.stringify(entrada.payload)}::jsonb,
                  ${entrada.prioridade ?? PRIORIDADE_PADRAO}::int, ${entrada.executarApos ?? new Date()}::timestamptz,
                  ${chave}::text, ${entrada.camposSensiveis ?? []}::text[], now())
          ON CONFLICT (tenant_id, chave_idempotencia) DO NOTHING
          RETURNING id::text AS id`;
      if (criados[0]) return { id: criados[0].id, duplicado: false };
      const existentes = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id::text AS id FROM jobs WHERE tenant_id = ${tenantId}::uuid AND chave_idempotencia = ${chave}::text`;
      return { id: existentes[0]?.id ?? '', duplicado: true };
    });
  }

  reivindicar(ctx: ContextoAcesso, tipos: string[], limite: number, leaseMs: number): Promise<JobReivindicado[]> {
    return this.prisma.comContexto(ctx, async (tx) => {
      const linhas = await tx.$queryRaw<LinhaJob[]>`
        UPDATE jobs SET status = 'EXECUTANDO', tentativas = tentativas + 1,
               bloqueado_ate = now() + (${leaseMs}::int * interval '1 millisecond'), atualizado_em = now()
        WHERE id IN (
          SELECT id FROM jobs
          WHERE status = 'PENDENTE' AND executar_apos <= now() AND tipo = ANY(${tipos}::text[])
          ORDER BY prioridade ASC, executar_apos ASC, criado_em ASC
          LIMIT ${limite}::int
          FOR UPDATE SKIP LOCKED)
        RETURNING id::text AS id, tenant_id::text AS tenant_id, tipo, payload, tentativas, prioridade`;
      // UPDATE ... RETURNING não garante ordem: a seleção já respeitou a prioridade, aqui só se reordena.
      return linhas.sort((a, b) => a.prioridade - b.prioridade).map((l) => ({
        id: l.id,
        tenantId: l.tenant_id,
        tipo: l.tipo,
        payload: l.payload,
        tentativas: l.tentativas,
        prioridade: l.prioridade,
      }));
    });
  }

  async concluir(ctx: ContextoAcesso, jobId: string, tentativa: number): Promise<boolean> {
    const n = await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE jobs SET status = 'CONCLUIDO', concluido_em = now(), bloqueado_ate = NULL, erro = NULL,
                      payload = payload - campos_sensiveis, atualizado_em = now()
      WHERE id = ${jobId}::uuid AND status = 'EXECUTANDO' AND tentativas = ${tentativa}::int`);
    return n > 0;
  }

  async reagendar(ctx: ContextoAcesso, jobId: string, tentativa: number, executarApos: Date, erro: string): Promise<boolean> {
    const n = await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE jobs SET status = 'PENDENTE', executar_apos = ${executarApos}::timestamptz, bloqueado_ate = NULL,
                      erro = ${erro}, atualizado_em = now()
      WHERE id = ${jobId}::uuid AND status = 'EXECUTANDO' AND tentativas = ${tentativa}::int`);
    return n > 0;
  }

  async adiar(ctx: ContextoAcesso, jobId: string, tentativa: number, executarApos: Date): Promise<boolean> {
    const n = await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE jobs SET status = 'PENDENTE', tentativas = tentativas - 1, executar_apos = ${executarApos}::timestamptz, bloqueado_ate = NULL,
                      atualizado_em = now()
      WHERE id = ${jobId}::uuid AND status = 'EXECUTANDO' AND tentativas = ${tentativa}::int`);
    return n > 0;
  }

  async falhar(ctx: ContextoAcesso, jobId: string, tentativa: number, erro: string): Promise<boolean> {
    const n = await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE jobs SET status = 'FALHOU', bloqueado_ate = NULL, erro = ${erro},
                      payload = payload - campos_sensiveis, atualizado_em = now()
      WHERE id = ${jobId}::uuid AND status = 'EXECUTANDO' AND tentativas = ${tentativa}::int`);
    return n > 0;
  }

  async estenderLease(ctx: ContextoAcesso, jobId: string, tentativa: number, leaseMs: number): Promise<boolean> {
    const n = await this.prisma.comContexto(ctx, (tx) => tx.$executeRaw`
      UPDATE jobs SET bloqueado_ate = now() + (${leaseMs}::int * interval '1 millisecond'), atualizado_em = now()
      WHERE id = ${jobId}::uuid AND status = 'EXECUTANDO' AND tentativas = ${tentativa}::int`);
    return n > 0;
  }

  existeAtividadeNaConversa(ctx: ContextoAcesso, conversaId: string, criadoApos: Date, excluirTipos: string[]): Promise<boolean> {
    return this.prisma.comContexto(ctx, async (tx) => {
      const r = await tx.$queryRaw<Array<{ existe: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM jobs
          WHERE status IN ('PENDENTE'::"StatusJob", 'EXECUTANDO'::"StatusJob")
            AND criado_em > ${criadoApos}::timestamptz
            AND payload->>'conversaId' = ${conversaId}::text
            AND NOT (tipo = ANY(${excluirTipos}::text[]))
        ) AS existe`;
      return r[0]?.existe === true;
    });
  }

  lerCampoDoJobEmExecucao(ctx: ContextoAcesso, filtro: { tipo: string; agenteId: string; conversaId: string; caminho: string[] }): Promise<string | null> {
    return this.prisma.comContexto(ctx, async (tx) => {
      const r = await tx.$queryRaw<Array<{ valor: string | null }>>`
        SELECT payload #>> ${filtro.caminho}::text[] AS valor FROM jobs
        WHERE status = 'EXECUTANDO'::"StatusJob"
          AND tipo = ${filtro.tipo}::text
          AND agente_id = ${filtro.agenteId}::uuid
          AND payload->>'conversaId' = ${filtro.conversaId}::text
        ORDER BY criado_em DESC
        LIMIT 1`;
      return r[0]?.valor ?? null;
    });
  }

  repassarAoJobMaisNovo(ctx: ContextoAcesso, f: FiltroRepasse, montar: (payloadAlvo: Record<string, unknown>) => GravacaoRepasse | null): Promise<string | null> {
    return this.prisma.comContexto(ctx, async (tx) => {
      // FOR UPDATE sem SKIP LOCKED: se o worker estiver reivindicando o alvo agora, espera; o Postgres reavalia o WHERE na linha nova e,
      // se ela virou EXECUTANDO, não devolve nada (nunca cai num job mais antigo). O claim usa SKIP LOCKED e não espera por nós.
      const alvos = await tx.$queryRaw<Array<{ id: string; payload: Record<string, unknown> }>>`
        SELECT j.id::text AS id, j.payload FROM jobs j
        JOIN jobs atual ON atual.id = ${f.jobAtualId}::uuid AND atual.tenant_id = j.tenant_id
        WHERE j.status = 'PENDENTE'::"StatusJob"
          AND j.tipo = ${f.tipo}::text
          AND j.agente_id = ${f.agenteId}::uuid
          AND j.payload->>'conversaId' = ${f.conversaId}::text
          AND j.payload @> ${JSON.stringify(f.contem)}::jsonb
          AND NOT (j.payload ? 'tentativaReprocesso')
          AND j.criado_em > atual.criado_em AND j.id <> atual.id
        ORDER BY j.criado_em DESC
        LIMIT 1
        FOR UPDATE OF j`;
      const alvo = alvos[0];
      if (!alvo) return null;
      const g = montar(alvo.payload);
      if (!g) return null;
      // A marca no job atual vale só para a execução dona do lease: se ela foi substituída, desfaz tudo (o lançamento faz o rollback).
      const marcados = await tx.$executeRaw`
        UPDATE jobs SET payload = payload || ${JSON.stringify(g.atual)}::jsonb, atualizado_em = now()
        WHERE id = ${f.jobAtualId}::uuid AND status = 'EXECUTANDO'::"StatusJob" AND tentativas = ${f.tentativa}::int`;
      if (marcados === 0) throw new Error('O job que repassava não está mais em execução nesta tentativa.');
      await tx.$executeRaw`
        UPDATE jobs SET payload = payload || ${JSON.stringify(g.alvo)}::jsonb,
               executar_apos = LEAST(executar_apos, ${g.executarAte}::timestamptz),
               campos_sensiveis = ARRAY(SELECT DISTINCT c FROM unnest(campos_sensiveis || ${g.sensiveis}::text[]) AS c),
               atualizado_em = now()
        WHERE id = ${alvo.id}::uuid`;
      return alvo.id;
    });
  }

  cancelarPendentes(ctx: ContextoAcesso, agenteId: string, motivo: string, t?: TransacaoCtx): Promise<ResultadoCancelamento> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      // O claim (FOR UPDATE SKIP LOCKED) e este UPDATE disputam a linha: quem perde reavalia o status e vê EXECUTANDO ou CANCELADO.
      const cancelados = await tx.$queryRaw<Array<{ tipo: string; n: number }>>`
        WITH c AS (
          UPDATE jobs SET status = 'CANCELADO'::"StatusJob", payload = payload - campos_sensiveis, concluido_em = now(),
                          bloqueado_ate = NULL, erro = ${motivo}, atualizado_em = now()
          WHERE tenant_id = ${tenantId}::uuid AND agente_id = ${agenteId}::uuid AND status = 'PENDENTE'::"StatusJob"
          RETURNING tipo)
        SELECT tipo, count(*)::int AS n FROM c GROUP BY tipo`;
      const rodando = await tx.$queryRaw<Array<{ n: number }>>`
        SELECT count(*)::int AS n FROM jobs
        WHERE tenant_id = ${tenantId}::uuid AND agente_id = ${agenteId}::uuid AND status = 'EXECUTANDO'::"StatusJob"`;
      return {
        porTipo: Object.fromEntries(cancelados.map((c) => [c.tipo, c.n])),
        total: cancelados.reduce((soma, c) => soma + c.n, 0),
        emExecucao: rodando[0]?.n ?? 0,
      };
    });
  }

  resumirDoAgente(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<ResumoFilaAgente> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.executar(ctx, t, async (tx) => {
      const r = await tx.$queryRaw<Array<{ pendentes: number; em_execucao: number; mais_antiga: Date | null }>>`
        SELECT count(*) FILTER (WHERE status = 'PENDENTE'::"StatusJob")::int AS pendentes,
               count(*) FILTER (WHERE status = 'EXECUTANDO'::"StatusJob")::int AS em_execucao,
               min(criado_em) FILTER (WHERE status = 'PENDENTE'::"StatusJob") AS mais_antiga
        FROM jobs
        WHERE tenant_id = ${tenantId}::uuid AND agente_id = ${agenteId}::uuid
          AND status IN ('PENDENTE'::"StatusJob", 'EXECUTANDO'::"StatusJob")`;
      return { pendentes: r[0]?.pendentes ?? 0, emExecucao: r[0]?.em_execucao ?? 0, maisAntigaEm: r[0]?.mais_antiga ?? null };
    });
  }

  existeJobMaisNovoNaConversa(ctx: ContextoAcesso, tipo: string, conversaId: string, chaveReferencia: string): Promise<boolean> {
    const tenantId = ctx.exigirTenant();
    return this.prisma.comContexto(ctx, async (tx) => {
      const r = await tx.$queryRaw<Array<{ existe: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM jobs j JOIN jobs ref ON ref.tenant_id = j.tenant_id
          WHERE ref.tenant_id = ${tenantId}::uuid AND ref.chave_idempotencia = ${chaveReferencia}::text
            AND j.tipo = ${tipo}::text AND j.payload->>'conversaId' = ${conversaId}::text
            AND NOT (j.payload ? 'tentativaReprocesso')
            AND j.criado_em > ref.criado_em AND j.id <> ref.id
        ) AS existe`;
      return r[0]?.existe === true;
    });
  }

  async chavesComJobMaisNovoNaConversa(ctx: ContextoAcesso, tipo: string, itens: Array<{ conversaId: string; chaveReferencia: string }>): Promise<Set<string>> {
    if (itens.length === 0) return new Set();
    const tenantId = ctx.exigirTenant();
    const conversas = itens.map((i) => i.conversaId);
    const chaves = itens.map((i) => i.chaveReferencia);
    return this.prisma.comContexto(ctx, async (tx) => {
      const r = await tx.$queryRaw<Array<{ chave: string }>>`
        SELECT DISTINCT p.chave AS chave
        FROM unnest(${conversas}::text[], ${chaves}::text[]) AS p(conversa_id, chave)
        JOIN jobs ref ON ref.tenant_id = ${tenantId}::uuid AND ref.chave_idempotencia = p.chave
        JOIN jobs j ON j.tenant_id = ref.tenant_id AND j.tipo = ${tipo}::text AND j.payload->>'conversaId' = p.conversa_id
                   AND NOT (j.payload ? 'tentativaReprocesso') AND j.criado_em > ref.criado_em AND j.id <> ref.id`;
      return new Set(r.map((l) => l.chave));
    });
  }

  recuperarExpirados(ctx: ContextoAcesso, maxTentativas: number): Promise<JobExpirado[]> {
    return this.prisma.comContexto(ctx, async (tx) => {
      const linhas = await tx.$queryRaw<Array<{ id: string; tenant_id: string; tipo: string; tentativas: number; status: string; payload: Record<string, unknown> }>>`
        UPDATE jobs SET
          status = CASE WHEN tentativas >= ${maxTentativas}::int THEN 'FALHOU'::"StatusJob" ELSE 'PENDENTE'::"StatusJob" END,
          erro = CASE WHEN tentativas >= ${maxTentativas}::int THEN 'Tempo de execução esgotado' ELSE erro END,
          payload = CASE WHEN tentativas >= ${maxTentativas}::int THEN payload - campos_sensiveis ELSE payload END,
          bloqueado_ate = NULL, atualizado_em = now()
        WHERE status = 'EXECUTANDO' AND bloqueado_ate < now()
        RETURNING id::text AS id, tenant_id::text AS tenant_id, tipo, tentativas, status::text AS status, payload`;
      // `payload` já sem os campos sensíveis quando o job falhou de vez: só o resíduo não sensível segue no evento.
      return linhas.map((l) => ({ id: l.id, tenantId: l.tenant_id, tipo: l.tipo, tentativas: l.tentativas, falhou: l.status === 'FALHOU', payloadResidual: l.status === 'FALHOU' ? l.payload : undefined }));
    });
  }
}
