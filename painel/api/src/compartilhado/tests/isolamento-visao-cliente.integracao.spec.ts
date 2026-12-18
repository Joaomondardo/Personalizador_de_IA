import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Isolamento entre duas empresas reais para as tabelas da visão do cliente (migrações 0007 e 0008):
 * `providers` (global NULL x da empresa), `tenant_skills` e `entradas_usadas`. Conectado como `painel_app`;
 * cada tentativa roda em transação desfeita.
 */
const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const B = randomUUID();
const provA = randomUUID();
const provB = randomUUID();
const provGlobal = randomUUID();
let dono: pg.Client;
let app: pg.Client;

async function comoApp<T>(tenantId: string | null, escopo: 'tenant' | 'global', fn: () => Promise<T>): Promise<T> {
  await app.query('BEGIN');
  try {
    await app.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', $2, true)", [tenantId ?? '', escopo]);
    return await fn();
  } finally {
    await app.query('ROLLBACK');
  }
}
async function falha(sql: string, params: unknown[] = []): Promise<{ message: string } | null> {
  await app.query('SAVEPOINT tentativa');
  try {
    await app.query(sql, params);
    await app.query('RELEASE SAVEPOINT tentativa');
    return null;
  } catch (erro) {
    await app.query('ROLLBACK TO SAVEPOINT tentativa');
    return erro as { message: string };
  }
}

beforeAll(async () => {
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await dono.connect();
  await app.connect();
  for (const [id, nome] of [[A, 'a'], [B, 'b']] as const) {
    await dono.query(`INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`, [id, `teste-vc-${nome}-${sufixo}`, `Teste VC ${nome}`]);
  }
  for (const [id, tenant] of [[provA, A], [provB, B], [provGlobal, null]] as const) {
    await dono.query(`INSERT INTO providers (id, tenant_id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, $2, $3, 'openai', true, '[]'::jsonb, now())`, [id, tenant, `Prov base ${sufixo} ${id.slice(0, 4)}`]);
  }
  await dono.query(`INSERT INTO tenant_skills (id, tenant_id, skill_chave, habilitada, atualizado_em) SELECT $1, $2, chave, false, now() FROM skills ORDER BY ordem LIMIT 1`, [randomUUID(), B]);
});

afterAll(async () => {
  await dono.query('DELETE FROM entradas_usadas WHERE tenant_id = ANY($1)', [[A, B]]);
  await dono.query('DELETE FROM tenant_skills WHERE tenant_id = ANY($1)', [[A, B]]);
  await dono.query('DELETE FROM providers WHERE id = ANY($1) OR nome LIKE $2', [[provA, provB, provGlobal], `Prov %${sufixo}%`]);
  await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[A, B]]);
  await app?.end();
  await dono?.end();
});

describe('providers (políticas da 0008) com dois tenants reais', () => {
  it('a empresa A lê os seus e os globais; nunca os da B', async () => {
    await comoApp(A, 'tenant', async () => {
      const ids = (await app.query('SELECT id FROM providers WHERE id = ANY($1)', [[provA, provB, provGlobal]])).rows.map((r) => r.id).sort();
      expect(ids).toEqual([provA, provGlobal].sort());
    });
    await comoApp(B, 'tenant', async () => {
      const ids = (await app.query('SELECT id FROM providers WHERE id = ANY($1)', [[provA, provB, provGlobal]])).rows.map((r) => r.id).sort();
      expect(ids).toEqual([provB, provGlobal].sort());
    });
    await comoApp(null, 'global', async () => {
      expect((await app.query('SELECT id FROM providers WHERE id = ANY($1)', [[provA, provB, provGlobal]])).rowCount).toBe(3);
    });
  });

  it('a empresa cria e altera só os próprios; não cria global nem de outra empresa; não vira global', async () => {
    await comoApp(A, 'tenant', async () => {
      expect(await falha(`INSERT INTO providers (id, tenant_id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, $2, $3, 'openai', true, '[]'::jsonb, now())`, [randomUUID(), A, `Prov ${sufixo} ok`])).toBeNull();
      expect((await falha(`INSERT INTO providers (id, tenant_id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, $2, $3, 'openai', true, '[]'::jsonb, now())`, [randomUUID(), B, `Prov ${sufixo} b`]))?.message).toMatch(/row-level security/);
      expect((await falha(`INSERT INTO providers (id, tenant_id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, NULL, $2, 'openai', true, '[]'::jsonb, now())`, [randomUUID(), `Prov ${sufixo} g`]))?.message).toMatch(/row-level security/);
      expect((await app.query(`UPDATE providers SET nome = 'x' WHERE id = $1`, [provA])).rowCount).toBe(1);
      expect((await app.query(`UPDATE providers SET nome = 'x' WHERE id = $1`, [provB])).rowCount).toBe(0);
      expect((await app.query(`UPDATE providers SET nome = 'x' WHERE id = $1`, [provGlobal])).rowCount).toBe(0);
      expect((await falha(`UPDATE providers SET tenant_id = NULL WHERE id = $1`, [provA]))?.message).toMatch(/row-level security/);
      expect((await falha(`UPDATE providers SET tenant_id = $2 WHERE id = $1`, [provA, B]))?.message).toMatch(/row-level security/);
      expect((await falha(`DELETE FROM providers WHERE id = $1`, [provA]))?.message).toMatch(/permission denied/);
    });
    await comoApp(null, 'global', async () => {
      expect(await falha(`INSERT INTO providers (id, tenant_id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, NULL, $2, 'openai', true, '[]'::jsonb, now())`, [randomUUID(), `Prov ${sufixo} gl`])).toBeNull();
      expect((await app.query(`UPDATE providers SET nome = nome WHERE id = $1`, [provGlobal])).rowCount).toBe(1);
    });
  });
});

describe('tenant_skills com dois tenants reais', () => {
  it('cada empresa lê e escreve só as suas linhas', async () => {
    const chave = (await dono.query('SELECT chave FROM skills ORDER BY ordem LIMIT 1')).rows[0].chave as string;
    await comoApp(A, 'tenant', async () => {
      expect((await app.query('SELECT 1 FROM tenant_skills WHERE tenant_id = $1', [B])).rowCount).toBe(0);
      expect((await falha(`INSERT INTO tenant_skills (id, tenant_id, skill_chave, habilitada, atualizado_em) VALUES ($1, $2, $3, false, now())`, [randomUUID(), B, chave]))?.message).toMatch(/row-level security/);
      expect(await falha(`INSERT INTO tenant_skills (id, tenant_id, skill_chave, habilitada, atualizado_em) VALUES ($1, $2, $3, false, now())`, [randomUUID(), A, chave])).toBeNull();
      expect((await app.query(`UPDATE tenant_skills SET habilitada = true WHERE tenant_id = $1`, [B])).rowCount).toBe(0);
      expect((await falha(`DELETE FROM tenant_skills WHERE tenant_id = $1`, [A]))?.message).toMatch(/permission denied/);
    });
    await comoApp(B, 'tenant', async () => {
      const r = await app.query('SELECT habilitada FROM tenant_skills WHERE tenant_id = $1', [B]);
      expect(r.rows).toEqual([{ habilitada: false }]);
    });
    // O que a A tentou não ficou (transação desfeita) e a linha da B continua desligada.
    expect((await dono.query('SELECT count(*)::int AS n FROM tenant_skills WHERE tenant_id = $1', [A])).rows[0].n).toBe(0);
  });
});

describe('entradas_usadas (anti-replay) só em escopo global', () => {
  it('escopo de tenant não lê nem grava; o global grava uma vez por nonce', async () => {
    const hash = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
    await comoApp(A, 'tenant', async () => {
      expect((await falha(`INSERT INTO entradas_usadas (id, tenant_id, nonce_hash, expira_em, atualizado_em) VALUES ($1, $2, $3, now() + interval '5 minutes', now())`, [randomUUID(), A, hash]))?.message).toMatch(/row-level security/);
      expect((await app.query('SELECT 1 FROM entradas_usadas')).rowCount).toBe(0);
    });
    await comoApp(null, 'global', async () => {
      const ins = (nonce: string, tenant: string) =>
        app.query(`INSERT INTO entradas_usadas (id, tenant_id, nonce_hash, expira_em, atualizado_em) VALUES ($1, $2, $3, now() + interval '5 minutes', now()) ON CONFLICT (nonce_hash) DO NOTHING`, [randomUUID(), tenant, nonce]);
      expect((await ins(hash, A)).rowCount).toBe(1);
      expect((await ins(hash, A)).rowCount).toBe(0); // replay: já usado
      expect((await ins(hash, B)).rowCount).toBe(0); // o hash é único no sistema todo
      expect((await app.query('SELECT 1 FROM entradas_usadas WHERE nonce_hash = $1', [hash])).rowCount).toBe(1);
    });
  });
});
