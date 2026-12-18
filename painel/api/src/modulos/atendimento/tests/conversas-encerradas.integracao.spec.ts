import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { carregarAmbiente } from '../../../compartilhado/infrastructure/ambiente';
import { PrismaService } from '../../../compartilhado/infrastructure/prisma.service';
import { GuardaConversaEncerrada } from '../application/services/guarda-conversa-encerrada';
import { PRAZO_CONVERSA_ENCERRADA_MS } from '../domain/atendimento';
import { ConversasEncerradasPrismaRepository } from '../infrastructure/repositories/conversas-encerradas.prisma-repository';

/**
 * Guarda de conversa encerrada contra o Postgres real (migração 0029): upsert que renova, leitura por prazo, isolamento por empresa (RLS)
 * e limpeza em escopo de sistema. Sem a migração aplicada no banco dos testes, o arquivo fica PULADO (nunca aprovado em silêncio).
 */
async function migracao0029Aplicada(): Promise<boolean> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  try {
    await c.connect();
    return (await c.query(`SELECT to_regclass('public.conversas_encerradas') IS NOT NULL AS ok`)).rows[0]?.ok === true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => undefined);
  }
}

let migrado = false;
const sufixo = randomUUID().slice(0, 8);
const tenantA = randomUUID();
const tenantB = randomUUID();
const agente = randomUUID();
const ctxDe = (t: string) => ContextoAcesso.doJob(t, randomUUID());
const chave = (conversaId = 'conv-1') => ({ agenteId: agente, canalTipo: 'uppchannel', conversaId });

let prisma: PrismaService;
let dono: pg.Client;
let guarda: GuardaConversaEncerrada;
let repo: ConversasEncerradasPrismaRepository;

beforeAll(async () => {
  migrado = await migracao0029Aplicada();
  if (!migrado) return;
  prisma = new PrismaService(carregarAmbiente());
  await prisma.onModuleInit();
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
  for (const [id, n] of [[tenantA, 'a'], [tenantB, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-enc-${n}-${sufixo}`, `Teste encerradas ${n}`]);
  }
  repo = new ConversasEncerradasPrismaRepository(prisma);
  guarda = new GuardaConversaEncerrada(repo);
});

afterAll(async () => {
  if (!migrado) return;
  await dono.query('DELETE FROM conversas_encerradas WHERE tenant_id = ANY($1::uuid[])', [[tenantA, tenantB]]);
  await dono.query('DELETE FROM tenants WHERE id = ANY($1::uuid[])', [[tenantA, tenantB]]);
  await dono.end();
  await prisma.onModuleDestroy?.();
});

describe('conversas_encerradas no Postgres', () => {
  beforeEach((c) => {
    if (!migrado) c.skip();
  });

  it('registrar grava uma linha e encerrar de novo só renova (motivo e instante), sem duplicar', async () => {
    await guarda.registrar(ctxDe(tenantA), chave(), 'transferido');
    const antes = (await dono.query('SELECT motivo, encerrada_em FROM conversas_encerradas WHERE tenant_id = $1', [tenantA])).rows;
    expect(antes).toHaveLength(1);
    expect(antes[0].motivo).toBe('transferido');
    await dono.query(`UPDATE conversas_encerradas SET encerrada_em = now() - interval '23 hours' WHERE tenant_id = $1`, [tenantA]);
    await guarda.registrar(ctxDe(tenantA), chave(), 'concluido');
    const depois = (await dono.query('SELECT motivo, encerrada_em > now() - interval \'1 minute\' AS recente FROM conversas_encerradas WHERE tenant_id = $1', [tenantA])).rows;
    expect(depois).toEqual([{ motivo: 'concluido', recente: true }]);
  });

  it('lê pelo prazo de 24 h: dentro está encerrada, vencida não', async () => {
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave())).toBe(true);
    await dono.query(`UPDATE conversas_encerradas SET encerrada_em = now() - interval '25 hours' WHERE tenant_id = $1`, [tenantA]);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave())).toBe(false);
    await dono.query(`UPDATE conversas_encerradas SET encerrada_em = now() - interval '23 hours' WHERE tenant_id = $1`, [tenantA]);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave())).toBe(true);
    expect(PRAZO_CONVERSA_ENCERRADA_MS).toBe(24 * 3_600_000);
  });

  it('isola por empresa (RLS), por agente, por canal e por conversa', async () => {
    expect(await guarda.estaEncerrada(ctxDe(tenantB), chave())).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), { ...chave(), agenteId: randomUUID() })).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), { ...chave(), canalTipo: 'simulado' })).toBe(false);
    expect(await guarda.estaEncerrada(ctxDe(tenantA), chave('outra'))).toBe(false);
    // A empresa B não enxerga nem altera a linha da A, mesmo pedindo a mesma conversa.
    await guarda.registrar(ctxDe(tenantB), chave(), 'transferido');
    const linhas = (await dono.query('SELECT tenant_id FROM conversas_encerradas WHERE conversa_id = $1 ORDER BY tenant_id', ['conv-1'])).rows.map((r) => r.tenant_id);
    expect(linhas.sort()).toEqual([tenantA, tenantB].sort());
  });

  it('a limpeza do sistema apaga só o que passou de 24 h, de todas as empresas', async () => {
    await dono.query(`UPDATE conversas_encerradas SET encerrada_em = now() - interval '30 hours' WHERE tenant_id = $1`, [tenantA]);
    await dono.query(`UPDATE conversas_encerradas SET encerrada_em = now() - interval '1 hour' WHERE tenant_id = $1`, [tenantB]);
    expect(await guarda.apagarVencidas()).toBeGreaterThanOrEqual(1);
    const restantes = (await dono.query('SELECT tenant_id FROM conversas_encerradas WHERE tenant_id = ANY($1::uuid[])', [[tenantA, tenantB]])).rows.map((r) => r.tenant_id);
    expect(restantes).toEqual([tenantB]);
  });

  it('o escopo de uma empresa não apaga a linha de outra', async () => {
    await guarda.registrar(ctxDe(tenantA), chave('c-limpa'), 'concluido');
    await dono.query(`UPDATE conversas_encerradas SET encerrada_em = now() - interval '30 hours' WHERE tenant_id = $1 AND conversa_id = 'c-limpa'`, [tenantA]);
    expect(await repo.apagarAnterioresA(ctxDe(tenantB), new Date())).toBe(1); // só a linha da B (1 h < agora)
    const a = (await dono.query(`SELECT 1 FROM conversas_encerradas WHERE tenant_id = $1 AND conversa_id = 'c-limpa'`, [tenantA])).rowCount;
    expect(a).toBe(1);
  });
});
