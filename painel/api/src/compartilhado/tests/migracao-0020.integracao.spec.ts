// Migração 0020 (DEV-361, entrega 6): marca a conversa de teste aberta pela equipe Upp. Banco DESCARTÁVEL, migrações aplicadas na ordem, sobre uma
// conversa que já existia.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoPainel, conectar, FabricaDeBancos } from '../../modulos/acesso/tests/banco-descartavel';

const M0020 = '0020_conversa_de_teste_pela_upp';
const pasta = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pasta, nome, 'migration.sql'), 'utf8');
const EMPRESA = '00000000-0000-4000-8000-0000000020a1';
const OUTRA = '00000000-0000-4000-8000-0000000020a2';

const fabrica = new FabricaDeBancos();
let dono: pg.Client;
let painel: pg.Client;

const COLUNAS = 'id, agent_id, tenant_id, user_id';
const VALORES = 'gen_random_uuid(), gen_random_uuid(), $1, gen_random_uuid()';

beforeAll(async () => {
  await fabrica.iniciar();
  const banco = await fabrica.vazio();
  dono = await conectar(banco.urlDono);
  const anteriores = readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0020).map((d) => d.name).sort();
  for (const m of anteriores) await dono.query(sql(m));
  await dono.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Um', 'um-0020', now()), ($2, 'Dois', 'dois-0020', now())`, [EMPRESA, OUTRA]);
  await dono.query(`INSERT INTO test_sessions (${COLUNAS}) VALUES (${VALORES})`, [EMPRESA]);
  await dono.query(sql(M0020));
  painel = await conectar(banco.urlPainel);
}, 240_000);
afterAll(async () => {
  await painel?.end().catch(() => undefined);
  await dono?.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0020: conversa de teste pela Upp', () => {
  it('a conversa que já existia continua sendo do cliente, e a API anterior continua gravando sem a coluna', async () => {
    await comoPainel(painel, () => painel.query(`INSERT INTO test_sessions (${COLUNAS}) VALUES (${VALORES})`, [EMPRESA]), 'tenant', EMPRESA);
    expect((await dono.query('SELECT da_upp FROM test_sessions')).rows).toEqual([{ da_upp: false }, { da_upp: false }]);
    await expect(dono.query(`INSERT INTO test_sessions (${COLUNAS}, da_upp) VALUES (${VALORES}, NULL)`, [EMPRESA])).rejects.toMatchObject({ code: '23502' });
  });

  it('o painel grava a marca na própria empresa e não vê a de outra', async () => {
    const gravar = (dona: string, escopo: string) =>
      comoPainel(painel, () => painel.query(`INSERT INTO test_sessions (${COLUNAS}, da_upp) VALUES (${VALORES}, true)`, [dona]), 'tenant', escopo);
    await gravar(EMPRESA, EMPRESA);
    await expect(gravar(OUTRA, EMPRESA)).rejects.toMatchObject({ code: '42501' });
    expect((await comoPainel(painel, () => painel.query('SELECT 1 FROM test_sessions WHERE da_upp'), 'tenant', OUTRA)).rowCount).toBe(0);
  });
});
