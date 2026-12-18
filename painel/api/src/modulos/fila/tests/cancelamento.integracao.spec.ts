import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../compartilhado/domain/emissor-eventos';
import type { EventoDominio } from '../../../compartilhado/domain/evento';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { migracao0025Aplicada } from '../../../compartilhado/tests/migracao-0025';
import { FilaApiService } from '../application/api/fila-api.service';
import { RegistroHandlers } from '../application/registro-handlers';
import { EnfileirarJobUseCase } from '../application/use-cases/enfileirar-job.use-case';
import { ProcessarFilaUseCase } from '../application/use-cases/processar-fila.use-case';
import { FilaPrismaRepository } from '../infrastructure/repositories/fila.prisma-repository';

let migrado = false;
/** Sem as migrações 0024/0025 no banco, os casos ficam PULADOS (não aprovados). */
const caso = (nome: string, fn: () => Promise<void>) =>
  it(nome, async (c) => {
    if (!migrado) c.skip();
    await fn();
  });

const tenantA = randomUUID();
const tenantB = randomUUID();
const agente1 = randomUUID();
const agente2 = randomUUID();
const sufixo = randomUUID().slice(0, 8);
const ctxA = ContextoAcesso.doJob(tenantA, randomUUID());
const ctxB = ContextoAcesso.doJob(tenantB, randomUUID());
const sistema = ContextoAcesso.sistema('teste-cancelamento');

let prisma: PrismaService;
let repo: FilaPrismaRepository;
let fila: FilaApiService;
let dono: pg.Client;

class EmissorFalso extends EmissorEventos {
  eventos: EventoDominio[] = [];
  emitir(evento: EventoDominio): void {
    this.eventos.push(evento);
  }
}

const TIPO_PROCESSAR = `atendimento.processar_mensagem.${sufixo}`;
const TIPO_ENVIO = `canais.enviar_mensagem.${sufixo}`;
const enfileirar = (ctx: ContextoAcesso, agenteId: string | null | undefined, tipo: string, extra: Record<string, unknown> = {}) =>
  fila.enfileirar(ctx, {
    tipo,
    payload: { conversaId: 'conv-1', mensagem: { texto: 'Texto sigiloso do contato' }, contato: { nome: 'Ana', telefone: '+5511999990000' }, ...extra },
    camposSensiveis: ['mensagem', 'contato'],
    ...(agenteId === undefined ? {} : { agenteId }),
  });
const linha = async (id: string) => (await dono.query('SELECT status, payload, erro, agente_id FROM jobs WHERE id = $1', [id])).rows[0];

beforeAll(async () => {
  migrado = await migracao0025Aplicada();
  if (!migrado) return;
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  repo = new FilaPrismaRepository(prisma);
  fila = new FilaApiService(new EnfileirarJobUseCase(repo), new RegistroHandlers(), repo);
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, 'Teste cancelamento', now())`, [id, `teste-cancel-${n}-${sufixo}`]);
  }
});

afterAll(async () => {
  await dono?.query('DELETE FROM jobs WHERE tenant_id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.query('DELETE FROM tenants WHERE id = ANY($1)', [[tenantA, tenantB]]);
  await dono?.end();
  await prisma?.onModuleDestroy();
});

describe('fila: cancelar a fila de um agente (Postgres real)', () => {
  caso('cancela só os pendentes do agente certo, conta por tipo, apaga o texto sensível e não toca em EXECUTANDO', async () => {
    const [p1, p2, e1] = [await enfileirar(ctxA, agente1, TIPO_PROCESSAR), await enfileirar(ctxA, agente1, TIPO_PROCESSAR), await enfileirar(ctxA, agente1, TIPO_ENVIO)];
    const outroAgente = await enfileirar(ctxA, agente2, TIPO_PROCESSAR);
    const semAgente = await enfileirar(ctxA, null, TIPO_PROCESSAR);
    const rodando = await enfileirar(ctxA, agente1, TIPO_PROCESSAR);
    await dono.query(`UPDATE jobs SET status = 'EXECUTANDO', tentativas = 1 WHERE id = $1`, [rodando.id]);

    const r = await fila.cancelarPendentes(ctxA, { agenteId: agente1 });
    expect(r.total).toBe(3);
    expect(r.porTipo).toEqual({ [TIPO_PROCESSAR]: 2, [TIPO_ENVIO]: 1 });
    expect(r.emExecucao).toBe(1);

    for (const id of [p1.id, p2.id, e1.id]) {
      const l = await linha(id);
      expect(l.status).toBe('CANCELADO');
      expect(l.erro).toBe('Cancelado: webhook trocado');
      // O texto e o contato foram apagados; o que não é sensível fica.
      expect(l.payload).toEqual({ conversaId: 'conv-1' });
    }
    expect((await linha(outroAgente.id)).status).toBe('PENDENTE');
    expect((await linha(semAgente.id)).status).toBe('PENDENTE');
    const execucao = await linha(rodando.id);
    expect(execucao.status).toBe('EXECUTANDO');
    expect(JSON.stringify(execucao.payload)).toContain('Texto sigiloso do contato');
  });

  caso('isola por empresa: o mesmo agente em outra empresa não é cancelado', async () => {
    const deB = await enfileirar(ctxB, agente2, TIPO_PROCESSAR);
    const deA = await enfileirar(ctxA, agente2, TIPO_PROCESSAR);
    const r = await fila.cancelarPendentes(ctxA, { agenteId: agente2 });
    expect(r.porTipo[TIPO_PROCESSAR]).toBeGreaterThanOrEqual(1);
    expect((await linha(deA.id)).status).toBe('CANCELADO');
    expect((await linha(deB.id)).status).toBe('PENDENTE');
    expect((await fila.resumirFilaDoAgente(ctxB, { agenteId: agente2 })).pendentes).toBe(1);
  });

  caso('cancelar de novo não encontra nada; CANCELADO nunca é reivindicado pelo worker', async () => {
    const j = await enfileirar(ctxA, agente1, TIPO_ENVIO);
    await fila.cancelarPendentes(ctxA, { agenteId: agente1 });
    expect((await fila.cancelarPendentes(ctxA, { agenteId: agente1 })).total).toBe(0);
    expect(await repo.reivindicar(sistema, [TIPO_ENVIO], 10, 60_000)).toEqual([]);
    expect((await linha(j.id)).status).toBe('CANCELADO');
  });

  caso('o resumo da fila conta pendentes e em execução e dá a data do mais antigo', async () => {
    const agente = randomUUID();
    expect(await fila.resumirFilaDoAgente(ctxA, { agenteId: agente })).toEqual({ pendentes: 0, emExecucao: 0, maisAntigaEm: null });
    const primeiro = await enfileirar(ctxA, agente, TIPO_PROCESSAR);
    await enfileirar(ctxA, agente, TIPO_ENVIO);
    const rodando = await enfileirar(ctxA, agente, TIPO_PROCESSAR);
    await dono.query(`UPDATE jobs SET status = 'EXECUTANDO' WHERE id = $1`, [rodando.id]);
    const r = await fila.resumirFilaDoAgente(ctxA, { agenteId: agente });
    expect(r).toMatchObject({ pendentes: 2, emExecucao: 1 });
    const esperado = (await dono.query('SELECT criado_em FROM jobs WHERE id = $1', [primeiro.id])).rows[0].criado_em as Date;
    expect(r.maisAntigaEm?.getTime()).toBe(esperado.getTime());
  });

  caso('o job enfileirado de dentro de um job de agente herda o agente; `agenteId: null` nega; fora de job fica sem agente', async () => {
    const handlers = new RegistroHandlers();
    const filaJob = new FilaApiService(new EnfileirarJobUseCase(repo), handlers, repo);
    const criados: Record<string, string> = {};
    const tipoPai = `teste.pai.${sufixo}`;
    handlers.registrar(tipoPai, async (ctx) => {
      criados.herdado = (await filaJob.enfileirar(ctx, { tipo: `teste.filho.${sufixo}`, payload: {} })).id;
      criados.negado = (await filaJob.enfileirar(ctx, { tipo: `teste.filho.${sufixo}`, payload: {}, agenteId: null })).id;
      criados.explicito = (await filaJob.enfileirar(ctx, { tipo: `teste.filho.${sufixo}`, payload: {}, agenteId: agente2 })).id;
    });
    const processar = new ProcessarFilaUseCase(repo, handlers, new EmissorFalso());
    await filaJob.enfileirar(ctxA, { tipo: tipoPai, payload: { agenteId: agente1 }, agenteId: agente1 });
    const [job] = await processar.reivindicar(1);
    expect(job?.tipo).toBe(tipoPai);
    await processar.executarJob(job!);
    expect((await linha(criados.herdado!)).agente_id).toBe(agente1);
    expect((await linha(criados.negado!)).agente_id).toBeNull();
    expect((await linha(criados.explicito!)).agente_id).toBe(agente2);
    expect((await linha((await filaJob.enfileirar(ctxA, { tipo: `teste.filho.${sufixo}`, payload: {} })).id)).agente_id).toBeNull();
  });

  caso('existeJobMaisNovoNaConversa: vê job mais novo da conversa em qualquer status e ignora reprocessos, outra conversa e outro tenant', async () => {
    const conversa = `conv-${sufixo}`;
    const ref = await fila.enfileirar(ctxA, { tipo: TIPO_PROCESSAR, payload: { conversaId: conversa }, chaveIdempotencia: `ref-${sufixo}` });
    const consulta = { tipo: TIPO_PROCESSAR, conversaId: conversa, chaveReferencia: `ref-${sufixo}` };
    expect(await fila.existeJobMaisNovoNaConversa(ctxA, consulta)).toBe(false);
    await fila.enfileirar(ctxA, { tipo: TIPO_PROCESSAR, payload: { conversaId: conversa, tentativaReprocesso: 1 } });
    await fila.enfileirar(ctxA, { tipo: TIPO_PROCESSAR, payload: { conversaId: 'outra' } });
    await fila.enfileirar(ctxB, { tipo: TIPO_PROCESSAR, payload: { conversaId: conversa } });
    expect(await fila.existeJobMaisNovoNaConversa(ctxA, consulta)).toBe(false);
    const nova = await fila.enfileirar(ctxA, { tipo: TIPO_PROCESSAR, payload: { conversaId: conversa } });
    expect(await fila.existeJobMaisNovoNaConversa(ctxA, consulta)).toBe(true);
    await dono.query(`UPDATE jobs SET status = 'CONCLUIDO' WHERE id = $1`, [nova.id]);
    expect(await fila.existeJobMaisNovoNaConversa(ctxA, consulta)).toBe(true);
    void ref;
  });
});
