// A limpeza entre testes (`FabricaDeBancos.limpo`): os testes do livro `upp_role_grants` dependem de ela devolver o banco ao estado de cópia
// nova do modelo. Aqui se prova que ela esvazia até o livro imutável, derruba sessão pendurada e NÃO reaproveita banco com esquema alterado.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type BancoTeste, bootstrapDireto, conectar, FabricaDeBancos } from './banco-descartavel';

const fabrica = new FabricaDeBancos();
let b: BancoTeste;

beforeAll(async () => {
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  await fabrica.encerrar();
});
beforeEach(async () => {
  b = await fabrica.limpo(b);
});

describe('limpo()', () => {
  it('teste que só gravou linhas: devolve o MESMO banco, vazio (até o livro imutável), com a sequência do livro de volta ao começo', async () => {
    const dono = await conectar(b.urlDono);
    await dono.query(`INSERT INTO tenants (id, company, nome, master, atualizado_em) VALUES (gen_random_uuid(), 'upp-teste', 'Upp Teste', true, now())`);
    await bootstrapDireto(dono, 'pessoa-p');
    const primeiraOrdem = (await dono.query('SELECT ordem::int AS o FROM upp_role_grants')).rows[0].o;
    await dono.end();

    const depois = await fabrica.limpo(b);
    expect(depois.nome).toBe(b.nome);
    const c = await conectar(depois.urlDono);
    try {
      expect((await c.query('SELECT (SELECT count(*) FROM upp_role_grants)::int AS livro, (SELECT count(*) FROM tenants)::int AS contas')).rows[0]).toEqual({ livro: 0, contas: 0 });
      await bootstrapDireto(c, 'pessoa-p'); // livro vazio de novo: o bootstrap volta a ser aceito
      expect((await c.query('SELECT ordem::int AS o FROM upp_role_grants')).rows[0].o).toBe(primeiraOrdem);
      // fora da limpeza, o livro continua imutável para o próprio dono
      await expect(c.query('DELETE FROM upp_role_grants')).rejects.toThrow(/registro imutavel/);
    } finally {
      await c.end();
    }
  });

  it('sessão deixada aberta com transação pendurada é derrubada; o banco volta limpo e é o mesmo', async () => {
    const presa = await conectar(b.urlDono);
    await presa.query('BEGIN');
    await bootstrapDireto(presa, 'pessoa-q'); // segura a trava do livro, sem confirmar

    const depois = await fabrica.limpo(b);
    expect(depois.nome).toBe(b.nome);
    await expect(presa.query('SELECT 1')).rejects.toThrow();
    await presa.end().catch(() => undefined);
    const c = await conectar(depois.urlDono);
    try {
      expect((await c.query('SELECT count(*)::int AS n FROM upp_role_grants')).rows[0].n).toBe(0);
      expect((await c.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'`)).rows[0].n).toBe(0);
    } finally {
      await c.end();
    }
  });

  it.each([
    ['função trocada', `CREATE OR REPLACE FUNCTION public.upp_aceita_pessoas_ficticias() RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$ SELECT true $$`],
    ['gatilho de imutabilidade desligado', 'ALTER TABLE upp_role_grants DISABLE TRIGGER upp_role_grants_imutavel'],
    ['privilégio novo', 'GRANT SELECT ON upp_role_grants TO motor_app'],
  ])('esquema alterado (%s): o banco NÃO é reaproveitado; vem uma cópia nova, com o esquema original', async (_nome, sql) => {
    const dono = await conectar(b.urlDono);
    await dono.query(sql);
    await dono.end();

    const depois = await fabrica.limpo(b);
    expect(depois.nome).not.toBe(b.nome);
    b = depois;
    const c = await conectar(b.urlDono);
    try {
      const r = await c.query(
        `SELECT upp_aceita_pessoas_ficticias() AS ficticias,
                (SELECT tgenabled::text FROM pg_trigger WHERE tgname = 'upp_role_grants_imutavel') AS gatilho,
                has_table_privilege('motor_app', 'upp_role_grants', 'SELECT') AS motor_le`,
      );
      expect(r.rows[0]).toEqual({ ficticias: false, gatilho: 'O', motor_le: false });
    } finally {
      await c.end();
    }
  });
});
