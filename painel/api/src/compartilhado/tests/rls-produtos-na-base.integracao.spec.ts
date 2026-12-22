import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Isolamento de `produtos_na_base` (migração 0016) entre duas empresas reais, conectado como `painel_app`. Cada tentativa é desfeita. */
const A = randomUUID();
const B = randomUUID();
let dono: pg.Client;
let app: pg.Client;

async function comoApp<T>(tenantId: string, escopo: 'tenant' | 'global', fn: () => Promise<T>): Promise<T> {
  await app.query('BEGIN');
  try {
    await app.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.escopo', $2, true)", [tenantId, escopo]);
    return await fn();
  } finally {
    await app.query('ROLLBACK');
  }
}
async function falha(sql: string, params: unknown[]): Promise<string | null> {
  await app.query('SAVEPOINT s');
  try {
    await app.query(sql, params);
    return null;
  } catch (erro) {
    await app.query('ROLLBACK TO SAVEPOINT s');
    return (erro as Error).message;
  }
}

beforeAll(async () => {
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await dono.connect();
  await app.connect();
  for (const [id, nome] of [[A, 'a'], [B, 'b']] as const) {
    await dono.query('INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())', [id, `teste-pnb-${nome}-${id.slice(0, 8)}`, `Teste PNB ${nome}`]);
    const base = randomUUID();
    const revisao = randomUUID();
    await dono.query(`INSERT INTO knowledge_bases (id, tenant_id, nome, atualizado_em) VALUES ($1, $2, 'Base', now())`, [base, id]);
    await dono.query(`INSERT INTO knowledge_revisions (id, base_id, tenant_id, numero, modelo_embedding, autor_id) VALUES ($1, $2, $3, 1, 'demo-hash-v1', $4)`, [revisao, base, id, randomUUID()]);
    await dono.query(`INSERT INTO produtos_na_base (tenant_id, estado, base_id, item_logico_id, revisao_id, hash_origem) VALUES ($1, 'COPIADO', $2, $3, $4, 'h')`, [id, base, randomUUID(), revisao]);
  }
});
afterAll(async () => {
  // Revisão é imutável por gatilho: a limpeza (só das duas empresas criadas aqui) usa o recurso dos outros specs.
  await dono.query('BEGIN');
  await dono.query('SET LOCAL session_replication_role = replica');
  for (const tabela of ['produtos_na_base', 'knowledge_revisions', 'knowledge_bases']) await dono.query(`DELETE FROM ${tabela} WHERE tenant_id = ANY($1)`, [[A, B]]);
  await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[A, B]]);
  await dono.query('COMMIT');
  await app?.end();
  await dono?.end();
});

describe('produtos_na_base: isolamento por empresa', () => {
  it('cada empresa lê e altera só a própria linha; ninguém apaga', async () => {
    await comoApp(A, 'tenant', async () => {
      expect((await app.query('SELECT tenant_id FROM produtos_na_base WHERE tenant_id = ANY($1)', [[A, B]])).rows).toEqual([{ tenant_id: A }]);
      expect((await app.query(`UPDATE produtos_na_base SET estado = 'CORTADO' WHERE tenant_id = $1`, [B])).rowCount).toBe(0);
      expect((await app.query(`UPDATE produtos_na_base SET estado = 'CORTADO' WHERE tenant_id = $1`, [A])).rowCount).toBe(1);
      expect(await falha('UPDATE produtos_na_base SET tenant_id = $2 WHERE tenant_id = $1', [A, B])).toMatch(/row-level security|duplicate key/);
      expect(await falha('DELETE FROM produtos_na_base WHERE tenant_id = $1', [A])).toMatch(/permission denied/);
      expect(await falha(`UPDATE produtos_na_base SET estado = 'OUTRO' WHERE tenant_id = $1`, [A])).toMatch(/check constraint/);
    });
    await comoApp(A, 'global', async () => {
      expect((await app.query('SELECT 1 FROM produtos_na_base WHERE tenant_id = ANY($1)', [[A, B]])).rowCount).toBe(2);
    });
  });
});
