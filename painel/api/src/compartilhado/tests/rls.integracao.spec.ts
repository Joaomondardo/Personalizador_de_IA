import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Integração com Postgres real: conectado como `painel_app` (o papel da API em execução),
 * em escopo de tenant A, não se lê nem se escreve nada do tenant B; auditoria só de inserção.
 * Dados de apoio criados pelo dono e removidos no fim; cada tentativa do painel_app roda em
 * transação desfeita (nada fica no banco).
 */
const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const B = randomUUID();
const baseA = randomUUID();
const baseB = randomUUID();
const userA = randomUUID();
const userB = randomUUID();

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

/** Executa a instrução esperando falha sem abortar a transação do teste. */
async function falha(cliente: pg.Client, sql: string, params: unknown[] = []): Promise<{ code?: string; message: string } | null> {
  await cliente.query('SAVEPOINT tentativa');
  try {
    await cliente.query(sql, params);
    await cliente.query('RELEASE SAVEPOINT tentativa');
    return null;
  } catch (erro) {
    await cliente.query('ROLLBACK TO SAVEPOINT tentativa');
    return erro as { code?: string; message: string };
  }
}

beforeAll(async () => {
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  app = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await dono.connect();
  await app.connect();
  for (const [id, nome] of [[A, 'a'], [B, 'b']] as const) {
    await dono.query(
      `INSERT INTO tenants (id, company, nome, atualizado_em) VALUES ($1, $2, $3, now())`,
      [id, `teste-rls-${nome}-${sufixo}`, `Teste RLS ${nome}`],
    );
  }
  await dono.query(`INSERT INTO knowledge_bases (id, tenant_id, nome, atualizado_em) VALUES ($1,$2,'Base A',now()), ($3,$4,'Base B',now())`, [baseA, A, baseB, B]);
  await dono.query(
    `INSERT INTO users (id, tenant_id, email, nome, papel, atualizado_em) VALUES ($1,$2,$3,'Ana','CLIENTE_GESTOR',now()), ($4,$5,$6,'Bia','CLIENTE_GESTOR',now())`,
    [userA, A, `a-${sufixo}@exemplo.test`, userB, B, `b-${sufixo}@exemplo.test`],
  );
  await dono.query(`INSERT INTO jobs (id, tenant_id, tipo, payload, atualizado_em) VALUES ($1,$2,'teste.rls','{}',now())`, [randomUUID(), B]);
});

afterAll(async () => {
  if (dono) {
    await dono.query('DELETE FROM jobs WHERE tenant_id = ANY($1)', [[A, B]]);
    await dono.query('DELETE FROM users WHERE tenant_id = ANY($1)', [[A, B]]);
    await dono.query('DELETE FROM knowledge_bases WHERE tenant_id = ANY($1)', [[A, B]]);
    await dono.query('DELETE FROM tenants WHERE id = ANY($1)', [[A, B]]);
    await dono.end();
  }
  await app?.end();
});

describe('isolamento entre tenants (RLS) como painel_app', () => {
  it('pré-condição: as linhas do tenant B existem (visto pelo dono)', async () => {
    const r = await dono.query('SELECT count(*)::int AS n FROM knowledge_bases WHERE tenant_id = $1', [B]);
    expect(r.rows[0].n).toBe(1);
  });

  it('em escopo de tenant A só lê linhas de A', async () => {
    await comoApp(A, 'tenant', async () => {
      const todas = await app.query('SELECT tenant_id FROM knowledge_bases WHERE tenant_id = ANY($1)', [[A, B]]);
      expect(todas.rows.map((r) => r.tenant_id)).toEqual([A]);
      const deB = await app.query('SELECT 1 FROM knowledge_bases WHERE tenant_id = $1', [B]);
      expect(deB.rowCount).toBe(0);
      const jobsB = await app.query('SELECT 1 FROM jobs WHERE tenant_id = $1', [B]);
      expect(jobsB.rowCount).toBe(0);
    });
  });

  it('sem contexto definido não vê nada', async () => {
    await app.query('BEGIN');
    try {
      const r = await app.query('SELECT 1 FROM knowledge_bases WHERE tenant_id = ANY($1)', [[A, B]]);
      expect(r.rowCount).toBe(0);
    } finally {
      await app.query('ROLLBACK');
    }
  });

  it('não escreve no tenant B: INSERT é recusado, UPDATE não alcança linhas e DELETE não é concedido', async () => {
    await comoApp(A, 'tenant', async () => {
      const insercao = await falha(app, `INSERT INTO knowledge_bases (id, tenant_id, nome, atualizado_em) VALUES ($1,$2,'Invasora',now())`, [randomUUID(), B]);
      expect(insercao?.message).toMatch(/row-level security/);
      const proprio = await app.query(`INSERT INTO knowledge_bases (id, tenant_id, nome, atualizado_em) VALUES ($1,$2,'Minha',now())`, [randomUUID(), A]);
      expect(proprio.rowCount).toBe(1);
      const atualizacao = await app.query(`UPDATE knowledge_bases SET nome = 'hack' WHERE id = $1`, [baseB]);
      expect(atualizacao.rowCount).toBe(0);
      const exclusao = await falha(app, 'DELETE FROM knowledge_bases WHERE id = $1', [baseA]);
      expect(exclusao?.code).toBe('42501'); // permission denied: sem hard delete
    });
    const intacta = await dono.query('SELECT nome FROM knowledge_bases WHERE id = $1', [baseB]);
    expect(intacta.rows[0].nome).toBe('Base B');
  });

  it('o job de B não é executável nem alterável por A', async () => {
    await comoApp(A, 'tenant', async () => {
      const r = await app.query(`UPDATE jobs SET status = 'CONCLUIDO' WHERE tenant_id = $1`, [B]);
      expect(r.rowCount).toBe(0);
      const ins = await falha(app, `INSERT INTO jobs (id, tenant_id, tipo, payload, atualizado_em) VALUES ($1,$2,'x','{}',now())`, [randomUUID(), B]);
      expect(ins?.message).toMatch(/row-level security/);
    });
  });

  it('tenants: o cliente vê só a própria empresa e não altera limite nem acesso', async () => {
    await comoApp(A, 'tenant', async () => {
      const r = await app.query('SELECT id FROM tenants WHERE id = ANY($1)', [[A, B]]);
      expect(r.rows.map((x) => x.id)).toEqual([A]);
      const upd = await app.query('UPDATE tenants SET limite_agentes = 999, acesso_habilitado = true WHERE id = $1', [A]);
      expect(upd.rowCount).toBe(0);
    });
    await comoApp(null, 'global', async () => {
      const upd = await app.query('UPDATE tenants SET limite_agentes = 5 WHERE id = $1', [A]);
      expect(upd.rowCount).toBe(1); // escopo global (master) pode; a transação é desfeita
    });
  });

  it('SEC-010: users e access_tokens (dormentes) não são acessíveis ao painel_app, em nenhum escopo', async () => {
    for (const escopo of [[A, 'tenant'], [null, 'global']] as const) {
      await comoApp(escopo[0], escopo[1], async () => {
        for (const sql of [
          'SELECT id FROM users LIMIT 1',
          'SELECT id FROM access_tokens LIMIT 1',
          `UPDATE users SET ultimo_login = now() WHERE id = $1`,
          `INSERT INTO access_tokens (id, user_id, tenant_id, tipo, token_hash, expira_em) VALUES (gen_random_uuid(), $1, $2, 'CONVITE', 'x', now())`,
        ]) {
          const e = await falha(app, sql, sql.includes('$2') ? [userA, A] : sql.includes('$1') ? [userA] : []);
          expect(e?.message, sql).toMatch(/permission denied/);
        }
      });
    }
  });

  it('SEC-010: nenhum hash de senha sobrou', async () => {
    const r = await dono.query(`SELECT count(*)::int AS senhas FROM users WHERE senha_hash IS NOT NULL`);
    expect(r.rows[0]).toEqual({ senhas: 0 });
  });

  it('equipes: leitura por tenant, escrita só global', async () => {
    const equipe = randomUUID();
    await comoApp(A, 'tenant', async () => {
      const ins = await falha(app, `INSERT INTO equipes (id, tenant_id, nome) VALUES ($1,$2,'Comercial')`, [equipe, A]);
      expect(ins?.message).toMatch(/row-level security/);
    });
    await comoApp(null, 'global', async () => {
      const ins = await app.query(`INSERT INTO equipes (id, tenant_id, nome) VALUES ($1,$2,'Comercial')`, [equipe, A]);
      expect(ins.rowCount).toBe(1);
    });
  });
});

describe('auditoria só de inserção', () => {
  const insere = `INSERT INTO audit_logs (id, tenant_id, tipo) VALUES ($1, $2, 'teste.rls')`;

  it('painel_app: INSERT só do próprio tenant (ou sem tenant); sem UPDATE, DELETE nem TRUNCATE', async () => {
    await comoApp(A, 'tenant', async () => {
      const id = randomUUID();
      expect((await app.query(insere, [id, A])).rowCount).toBe(1);
      expect((await app.query(insere, [randomUUID(), null])).rowCount).toBe(1);
      expect((await falha(app, insere, [randomUUID(), B]))?.message).toMatch(/row-level security/);
      // o cliente não lê a auditoria (SELECT só em escopo global)
      expect((await app.query('SELECT 1 FROM audit_logs WHERE id = $1', [id])).rowCount).toBe(0);
      expect((await falha(app, `UPDATE audit_logs SET resumo = 'x' WHERE id = $1`, [id]))?.code).toBe('42501');
      expect((await falha(app, 'DELETE FROM audit_logs WHERE id = $1', [id]))?.code).toBe('42501');
      expect((await falha(app, 'TRUNCATE audit_logs'))?.code).toBe('42501');
    });
  });

  it('o dono (que ignora RLS e privilégios) também esbarra nos triggers de imutabilidade', async () => {
    await dono.query('BEGIN');
    try {
      const id = randomUUID();
      await dono.query(insere, [id, A]);
      expect((await falha(dono, `UPDATE audit_logs SET resumo = 'x' WHERE id = $1`, [id]))?.message).toMatch(/imutavel/);
      expect((await falha(dono, 'DELETE FROM audit_logs WHERE id = $1', [id]))?.message).toMatch(/imutavel/);
      for (const tabela of ['audit_logs', 'action_logs', 'token_audits', 'test_snapshots']) {
        expect((await falha(dono, `TRUNCATE ${tabela}`))?.message, tabela).toMatch(/imutavel/);
      }
    } finally {
      await dono.query('ROLLBACK');
    }
  });

  it('action_logs, token_audits e test_snapshots: sem UPDATE nem DELETE para o painel_app', async () => {
    await comoApp(A, 'tenant', async () => {
      for (const tabela of ['action_logs', 'token_audits', 'test_snapshots']) {
        expect((await falha(app, `UPDATE ${tabela} SET criado_em = now()`))?.code, `update ${tabela}`).toBe('42501');
        expect((await falha(app, `DELETE FROM ${tabela}`))?.code, `delete ${tabela}`).toBe('42501');
      }
    });
  });
});
