// Migração 0047: livro imutável de concessões do papel MASTER (ADR sessao-administrativa-e-papel-master §11: I1 a I3, I6 a I12, I15).
// Postgres real, em banco DESCARTÁVEL criado no servidor local (nada é escrito no banco de desenvolvimento: o livro é imutável).
// Cada teste começa com o banco no estado de cópia nova do modelo (`fabrica.limpo`, ver banco-descartavel.ts).
import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  type BancoTeste,
  FabricaDeBancos,
  CHAVE_TRAVA,
  bootstrapDireto,
  comoPainel,
  conectar,
  esperarEsperandoTrava,
  inserir,
  pelaApi,
} from './banco-descartavel';

const fabrica = new FabricaDeBancos();
let b: BancoTeste;
let dono: pg.Client;
let painel: pg.Client;
const abertos: pg.Client[] = [];

async function abrir(url: string): Promise<pg.Client> {
  const c = await conectar(url);
  abertos.push(c);
  return c;
}
async function erroDe(p: Promise<unknown>): Promise<pg.DatabaseError> {
  try {
    await p;
  } catch (e) {
    return e as pg.DatabaseError;
  }
  throw new Error('era esperado um erro');
}
const linhas = async (c: pg.Client) => (await c.query('SELECT pessoa_id, acao, ordem::int AS ordem, responsavel FROM upp_role_grants ORDER BY ordem')).rows;
/** P e Q vigentes (P por bootstrap, Q concedido pela API). */
async function doisMasters() {
  await bootstrapDireto(dono, 'pessoa-p');
  await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
}

beforeAll(async () => {
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  await fabrica.encerrar();
});
beforeEach(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  b = await fabrica.limpo(b);
  dono = await abrir(b.urlDono);
  painel = await abrir(b.urlPainel);
});
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
});

describe('I1: a 0047 e os privilégios', () => {
  it('não cria linha; sinal de ambiente começa falso; enum Papel intocado', async () => {
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(0);
    expect((await dono.query('SELECT upp_aceita_pessoas_ficticias() AS v')).rows[0].v).toBe(false);
    const e = await dono.query(`SELECT array_agg(enumlabel::text ORDER BY enumsortorder) l FROM pg_enum WHERE enumtypid = '"Papel"'::regtype`);
    expect(e.rows[0].l).not.toContain('UPP_SEM_ACESSO');
  });

  it('painel_app lê e insere em escopo global, sem enviar ordem nem criado_em; só o escopo global enxerga', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
    const global = await comoPainel(painel, () => painel.query('SELECT count(*)::int n FROM upp_role_grants'));
    expect(global.rows[0].n).toBe(2);
    const tenant = await comoPainel(painel, () => painel.query('SELECT count(*)::int n FROM upp_role_grants'), 'tenant', '11111111-1111-1111-1111-111111111111');
    expect(tenant.rows[0].n).toBe(0);
    const semEscopo = await painel.query('SELECT count(*)::int n FROM upp_role_grants');
    expect(semEscopo.rows[0].n).toBe(0);
  });

  it('painel_app: UPDATE, DELETE e TRUNCATE recusados (sem privilégio)', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    for (const sql of ["UPDATE upp_role_grants SET motivo = 'xxx'", 'DELETE FROM upp_role_grants', 'TRUNCATE upp_role_grants']) {
      const e = await erroDe(comoPainel(painel, () => painel.query(sql)));
      expect(e.code, sql).toBe('42501');
    }
  });

  it('I10: motor_app sem acesso; tenant não insere; painel_app com responsável nulo é recusado pela policy, mesmo com livro vazio', async () => {
    const motor = await abrir(b.urlMotor);
    expect((await erroDe(motor.query('SELECT 1 FROM upp_role_grants'))).code).toBe('42501');
    expect((await erroDe(motor.query("INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel, motivo) VALUES ('x','x','CONCEDER','MASTER','resp','motivo')"))).code).toBe('42501');
    // livro vazio, responsável nulo, escopo global: o gatilho aceita (bootstrap), a policy recusa
    const sem = await erroDe(comoPainel(painel, () => inserir(painel, 'pessoa-p', 'CONCEDER', null, 'operador: x')));
    expect(sem.code).toBe('42501');
    expect(sem.message).toMatch(/row-level security/);
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(0);
    // escopo de tenant com responsável válido: recusado
    await bootstrapDireto(dono, 'pessoa-p');
    const t = await erroDe(comoPainel(painel, () => inserir(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p'), 'tenant', '11111111-1111-1111-1111-111111111111'));
    expect(['42501', 'P0001']).toContain(t.code);
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(1);
  });

  it('I10: upp_dono recebe recusa de UPDATE, DELETE e TRUNCATE (gatilho de imutabilidade)', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    for (const sql of ["UPDATE upp_role_grants SET motivo = 'xxx'", 'DELETE FROM upp_role_grants', 'TRUNCATE upp_role_grants']) {
      await dono.query('BEGIN');
      const e = await erroDe(dono.query(sql));
      await dono.query('ROLLBACK');
      expect(e.message, sql).toMatch(/registro imutavel/);
    }
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(1);
  });
});

describe('I2: CHECKs', () => {
  const base = { pessoa: 'pessoa-p', rotulo: 'Rotulo', acao: 'CONCEDER', papel: 'MASTER', resp: 'Operador', motivo: 'motivo valido' };
  const tenta = async (alt: Partial<typeof base> & { respPessoa?: string | null }) => {
    const v = { ...base, ...alt };
    await dono.query('BEGIN');
    const e = await erroDe(
      dono.query(
        `INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [v.pessoa, v.rotulo, v.acao, v.papel, null, v.resp, v.motivo],
      ),
    );
    await dono.query('ROLLBACK');
    return e;
  };

  it.each([
    ['papel fora de MASTER e UPP', { papel: 'CLIENTE_GESTOR' }],
    ['ação inválida', { acao: 'APAGAR' }],
    ['pessoa com espaço', { pessoa: 'a b' }],
    ['pessoa com |', { pessoa: 'a|b' }],
    ['pessoa com controle', { pessoa: 'a\tb' }],
    ['pessoa não ASCII', { pessoa: 'josé' }],
    ['pessoa com 65 caracteres', { pessoa: 'a'.repeat(65) }],
    ['pessoa vazia', { pessoa: '' }],
    ['concessão sem rótulo', { rotulo: null as unknown as string }],
    ['controle no motivo', { motivo: 'abc\ndef' }],
    ['controle no rótulo', { rotulo: 'a\u0007b' }],
    ['controle no responsável', { resp: 'abc\ndef' }],
    ['motivo curto', { motivo: 'ab' }],
    ['responsável vazio', { resp: '' }],
    ['rótulo vazio', { rotulo: '' }],
    ['rótulo com 81 caracteres', { rotulo: 'r'.repeat(81) }],
  ])('recusa %s', async (_nome, alt) => {
    const e = await tenta(alt as never);
    expect(e.code).toBe('23514');
  });

  it('aceita pessoa com 64 caracteres ASCII imprimíveis', async () => {
    await dono.query("INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel, motivo) VALUES ($1,'R','CONCEDER','MASTER','Operador','motivo ok')", ['a!{}~'.padEnd(64, 'z')]);
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(1);
  });

  it('responsável com formato inválido nunca grava (o gatilho já o recusa por não ser MASTER; a CHECK é a segunda defesa)', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    const e = await erroDe(inserir(dono, 'pessoa-q', 'CONCEDER', 'com espaco'));
    expect(e.message).toBe('RESPONSAVEL_NAO_MASTER');
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(1);
  });
});

describe('I3: gatilho', () => {
  it('CONCEDER duplicado, REVOGAR sem concessão, revogar o único MASTER', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    expect((await erroDe(pelaApi(painel, 'pessoa-p', 'CONCEDER', 'pessoa-p'))).message).toBe('MASTER_JA_CONCEDIDO');
    expect((await erroDe(pelaApi(painel, 'pessoa-z', 'REVOGAR', 'pessoa-p'))).message).toBe('MASTER_NAO_CONCEDIDO');
    expect((await erroDe(pelaApi(painel, 'pessoa-p', 'REVOGAR', 'pessoa-p'))).message).toBe('ULTIMO_MASTER');
    expect(await linhas(dono)).toHaveLength(1);
  });

  it('revogar e reconceder: a última linha decide; revogar quem já foi revogado é recusado', async () => {
    await doisMasters();
    await pelaApi(painel, 'pessoa-q', 'REVOGAR', 'pessoa-p');
    expect((await erroDe(pelaApi(painel, 'pessoa-q', 'REVOGAR', 'pessoa-p'))).message).toBe('MASTER_NAO_CONCEDIDO');
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
    expect((await dono.query('SELECT pessoa_id FROM upp_masters_vigentes_efetivos() ORDER BY 1')).rows.map((r) => r.pessoa_id)).toEqual(['pessoa-p', 'pessoa-q']);
  });

  it('ordem e criado_em enviados pelo cliente são sobrescritos', async () => {
    await dono.query(
      `INSERT INTO upp_role_grants (ordem, criado_em, pessoa_id, pessoa_rotulo, acao, papel, responsavel, motivo)
       VALUES (999999, '2000-01-01T00:00:00Z', 'pessoa-p', 'R', 'CONCEDER', 'MASTER', 'Operador', 'motivo ok')`,
    );
    const r = (await dono.query(`SELECT ordem::int AS ordem, criado_em > now() - interval '1 minute' AS recente FROM upp_role_grants`)).rows[0];
    expect(r.ordem).not.toBe(999999);
    expect(r.recente).toBe(true);
  });

  it('ordem cresce a cada linha (sem repetição)', async () => {
    await doisMasters();
    await pelaApi(painel, 'pessoa-q', 'REVOGAR', 'pessoa-p');
    const ordens = (await linhas(dono)).map((l) => l.ordem);
    expect([...ordens].sort((x, y) => x - y)).toEqual(ordens);
    expect(new Set(ordens).size).toBe(ordens.length);
  });
});

describe('I6: duas revogações simultâneas (determinístico, com a trava)', () => {
  it('A revoga B segurando a trava; B espera (pg_locks); A confirma; a revogação do último MASTER recebe ULTIMO_MASTER', async () => {
    await doisMasters();
    const a = await abrir(b.urlPainel);
    const c = await abrir(b.urlPainel);
    const obs = await abrir(b.urlDono);
    await a.query('BEGIN');
    await a.query("SELECT set_config('app.escopo', 'global', true)");
    await inserir(a, 'pessoa-q', 'REVOGAR', 'pessoa-p'); // segura a trava, sem confirmar
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.escopo', 'global', true)");
    const segunda = erroDe(inserir(c, 'pessoa-p', 'REVOGAR', 'pessoa-p')); // revogar o que sobraria
    await esperarEsperandoTrava(obs, b.nome);
    await a.query('COMMIT');
    const e = await segunda;
    await c.query('ROLLBACK');
    expect(e.message).toBe('ULTIMO_MASTER');
    expect((await dono.query('SELECT pessoa_id FROM upp_masters_vigentes_efetivos()')).rows.map((r) => r.pessoa_id)).toEqual(['pessoa-p']);
  });

  it('A11: os dois MASTERs se revogam ao mesmo tempo: exatamente um sucesso', async () => {
    await doisMasters();
    const a = await abrir(b.urlPainel);
    const c = await abrir(b.urlPainel);
    const obs = await abrir(b.urlDono);
    await a.query('BEGIN');
    await a.query("SELECT set_config('app.escopo', 'global', true)");
    await inserir(a, 'pessoa-q', 'REVOGAR', 'pessoa-p');
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.escopo', 'global', true)");
    const segunda = erroDe(inserir(c, 'pessoa-p', 'REVOGAR', 'pessoa-q'));
    await esperarEsperandoTrava(obs, b.nome);
    await a.query('COMMIT');
    const e = await segunda;
    await c.query('ROLLBACK');
    expect(e.message).toBe('RESPONSAVEL_NAO_MASTER'); // o responsável da segunda acabou de ser revogado
    expect((await dono.query('SELECT count(*)::int n FROM upp_masters_vigentes_efetivos()')).rows[0].n).toBe(1);
  });
});

describe('I8: ordem pela confirmação e responsável vigente', () => {
  it('B segura a trava; A insere CONCEDER P e espera; B revoga P e confirma; A confirma: a ordem de A é maior, P fica vigente e o segundo CONCEDER é recusado', async () => {
    await doisMasters(); // P (pessoa-p) e Q vigentes
    await pelaApi(painel, 'pessoa-r', 'CONCEDER', 'pessoa-p'); // alvo
    const A = await abrir(b.urlPainel);
    const B = await abrir(b.urlPainel);
    const obs = await abrir(b.urlDono);
    await B.query('BEGIN');
    await B.query("SELECT set_config('app.escopo', 'global', true)");
    await B.query(`SELECT ${CHAVE_TRAVA}`); // B segura a trava
    await A.query('BEGIN');
    await A.query("SELECT set_config('app.escopo', 'global', true)");
    // A começa DEPOIS de B segurar a trava, mas só confirma por último. Antes, revogamos o alvo para A poder conceder de novo.
    const aInsere = inserir(A, 'pessoa-r', 'CONCEDER', 'pessoa-q').then(
      () => null,
      (e: pg.DatabaseError) => e,
    );
    await esperarEsperandoTrava(obs, b.nome);
    await inserir(B, 'pessoa-r', 'REVOGAR', 'pessoa-p'); // B (dono da trava) revoga e confirma primeiro
    await B.query('COMMIT');
    expect(await aInsere).toBeNull(); // A passou a ver a revogação de B e pôde conceder
    await A.query('COMMIT');
    const l = await linhas(dono);
    const ult = l.filter((x) => x.pessoa_id === 'pessoa-r');
    expect(ult.map((x) => x.acao)).toEqual(['CONCEDER', 'REVOGAR', 'CONCEDER']); // ordem = ordem de confirmação
    expect(ult[2].ordem).toBeGreaterThan(ult[1].ordem);
    expect((await dono.query('SELECT count(*)::int n FROM upp_masters_vigentes_efetivos() WHERE pessoa_id = $1', ['pessoa-r'])).rows[0].n).toBe(1);
    expect((await erroDe(pelaApi(painel, 'pessoa-r', 'CONCEDER', 'pessoa-p'))).message).toBe('MASTER_JA_CONCEDIDO');
  });

  it('CONCEDER e REVOGAR da mesma pessoa com commit em ordem invertida em relação ao INSERT: o estado final segue a ordem dos commits', async () => {
    await doisMasters();
    const A = await abrir(b.urlPainel);
    const B = await abrir(b.urlPainel);
    const obs = await abrir(b.urlDono);
    // A concede 'pessoa-s' e segura sem confirmar; B (começou depois) tenta revogar 'pessoa-s' e espera a trava; ao A confirmar, B revoga.
    await A.query('BEGIN');
    await A.query("SELECT set_config('app.escopo', 'global', true)");
    await inserir(A, 'pessoa-s', 'CONCEDER', 'pessoa-p');
    await B.query('BEGIN');
    await B.query("SELECT set_config('app.escopo', 'global', true)");
    const bRevoga = inserir(B, 'pessoa-s', 'REVOGAR', 'pessoa-q').then(
      () => null,
      (e: pg.DatabaseError) => e,
    );
    await esperarEsperandoTrava(obs, b.nome);
    await A.query('COMMIT');
    expect(await bRevoga).toBeNull();
    await B.query('COMMIT');
    const s = (await linhas(dono)).filter((x) => x.pessoa_id === 'pessoa-s');
    expect(s.map((x) => x.acao)).toEqual(['CONCEDER', 'REVOGAR']);
    expect((await dono.query('SELECT count(*)::int n FROM upp_masters_vigentes_efetivos() WHERE pessoa_id = $1', ['pessoa-s'])).rows[0].n).toBe(0);
  });

  it('responsável não vigente é recusado, inclusive revogado por outra conexão já confirmada', async () => {
    await doisMasters();
    const outra = await abrir(b.urlPainel);
    await pelaApi(outra, 'pessoa-q', 'REVOGAR', 'pessoa-p'); // outra conexão confirma a revogação de Q
    expect((await erroDe(pelaApi(painel, 'pessoa-x', 'CONCEDER', 'pessoa-q'))).message).toBe('RESPONSAVEL_NAO_MASTER');
    expect((await erroDe(pelaApi(painel, 'pessoa-x', 'CONCEDER', 'nunca-foi-master'))).message).toBe('RESPONSAVEL_NAO_MASTER');
    // transação já aberta antes da revogação: o gatilho lê o estado depois da trava
    const A = await abrir(b.urlPainel);
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
    await A.query('BEGIN');
    await A.query("SELECT set_config('app.escopo', 'global', true)");
    await A.query('SELECT 1');
    await pelaApi(outra, 'pessoa-q', 'REVOGAR', 'pessoa-p');
    expect((await erroDe(inserir(A, 'pessoa-y', 'CONCEDER', 'pessoa-q'))).message).toBe('RESPONSAVEL_NAO_MASTER');
    await A.query('ROLLBACK');
  });
});

describe('I9: bootstrap no gatilho', () => {
  it('responsável nulo com livro vazio: aceito; com vigente: recusado', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    const e = await erroDe(bootstrapDireto(dono, 'pessoa-z'));
    expect(e.message).toBe('RESPONSAVEL_NAO_MASTER');
  });

  it('dois bootstraps concorrentes: um aceito, o outro RESPONSAVEL_NAO_MASTER', async () => {
    const d1 = await abrir(b.urlDono);
    const d2 = await abrir(b.urlDono);
    const trava = await abrir(b.urlDono);
    const obs = await abrir(b.urlDono);
    await trava.query('BEGIN');
    await trava.query(`SELECT ${CHAVE_TRAVA}`);
    const r1 = bootstrapDireto(d1, 'pessoa-a').then(() => null, (e: pg.DatabaseError) => e);
    const r2 = bootstrapDireto(d2, 'pessoa-b').then(() => null, (e: pg.DatabaseError) => e);
    await esperarEsperandoTrava(obs, b.nome, 2);
    await trava.query('COMMIT');
    const res = await Promise.all([r1, r2]);
    expect(res.filter((e) => e === null)).toHaveLength(1);
    expect(res.find((e) => e !== null)!.message).toBe('RESPONSAVEL_NAO_MASTER');
    expect((await dono.query('SELECT count(*)::int n FROM upp_masters_vigentes_efetivos()')).rows[0].n).toBe(1);
  });
});

describe('I11: isolamento de transação', () => {
  it.each(['REPEATABLE READ', 'SERIALIZABLE'])('%s recusa', async (nivel) => {
    await dono.query(`BEGIN ISOLATION LEVEL ${nivel}`);
    const e = await erroDe(bootstrapDireto(dono, 'pessoa-p'));
    await dono.query('ROLLBACK');
    expect(e.message).toBe('UPP_ROLE_GRANTS_ISOLAMENTO');
  });
});

describe('I12: nenhum erro do gatilho traz pessoa_id', () => {
  it('mensagem, detalhe, dica e contexto sem o identificador', async () => {
    const SECRETO = 'zz-pessoa-secreta-9';
    const RESP = 'zz-resp-secreto-7';
    await bootstrapDireto(dono, 'pessoa-p');
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p');
    const erros = [
      await erroDe(pelaApi(painel, SECRETO, 'CONCEDER', RESP)), // RESPONSAVEL_NAO_MASTER
      await erroDe(pelaApi(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p')), // MASTER_JA_CONCEDIDO
      await erroDe(pelaApi(painel, SECRETO, 'REVOGAR', 'pessoa-p')), // MASTER_NAO_CONCEDIDO
      await erroDe(bootstrapDireto(dono, SECRETO)), // RESPONSAVEL_NAO_MASTER (nulo com vigente)
    ];
    await pelaApi(painel, 'pessoa-q', 'REVOGAR', 'pessoa-p');
    erros.push(await erroDe(pelaApi(painel, 'pessoa-p', 'REVOGAR', 'pessoa-p'))); // ULTIMO_MASTER
    await dono.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    erros.push(await erroDe(inserir(dono, SECRETO, 'CONCEDER', null)));
    await dono.query('ROLLBACK');
    expect(erros.map((e) => e.message)).toEqual([
      'RESPONSAVEL_NAO_MASTER',
      'MASTER_JA_CONCEDIDO',
      'MASTER_NAO_CONCEDIDO',
      'RESPONSAVEL_NAO_MASTER',
      'ULTIMO_MASTER',
      'UPP_ROLE_GRANTS_ISOLAMENTO',
    ]);
    for (const e of erros) {
      const tudo = JSON.stringify({ m: e.message, d: e.detail, h: e.hint, w: e.where, i: e.internalQuery });
      for (const t of [SECRETO, RESP, 'pessoa-p', 'pessoa-q']) expect(tudo).not.toContain(t);
      expect(e.detail).toBeUndefined();
      expect(e.hint).toBeUndefined();
    }
  });
});

describe('I15: pessoas fictícias e vigentes efetivos', () => {
  it('com o sinal falso a função ignora prefixos reservados (em qualquer caixa); com o sinal verdadeiro conta', async () => {
    await bootstrapDireto(dono, 'demo-x'); // livro vazio: o gatilho aceita
    await dono.query("INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel, motivo) VALUES ('Aceite-y','R','CONCEDER','MASTER','Operador','motivo ok')");
    expect((await dono.query('SELECT count(*)::int n FROM upp_masters_vigentes_efetivos()')).rows[0].n).toBe(0);
    expect((await dono.query("SELECT upp_pessoa_reservada('E2E-Z') AS a, upp_pessoa_reservada('real-1') AS b")).rows[0]).toEqual({ a: true, b: false });
    // com o sinal falso, um reservado não vale como responsável
    expect((await erroDe(pelaApi(painel, 'pessoa-q', 'CONCEDER', 'demo-x'))).message).toBe('RESPONSAVEL_NAO_MASTER');
    await dono.query('CREATE OR REPLACE FUNCTION public.upp_aceita_pessoas_ficticias() RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$ SELECT true $$');
    expect((await dono.query('SELECT pessoa_id FROM upp_masters_vigentes_efetivos() ORDER BY 1')).rows.map((r) => r.pessoa_id)).toEqual(['Aceite-y', 'demo-x']);
    await pelaApi(painel, 'pessoa-q', 'CONCEDER', 'demo-x'); // com o sinal verdadeiro, vale
  });

  it('painel_app não consegue alterar nem recriar o sinal de ambiente', async () => {
    const f = 'CREATE OR REPLACE FUNCTION public.upp_aceita_pessoas_ficticias() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$';
    expect(['42501']).toContain((await erroDe(painel.query(f))).code);
    expect((await erroDe(painel.query('ALTER FUNCTION public.upp_aceita_pessoas_ficticias() VOLATILE'))).code).toBe('42501');
    expect((await erroDe(painel.query('DROP FUNCTION public.upp_masters_vigentes_efetivos()'))).code).toBe('42501');
    // nem criar uma função homônima em outro esquema que a sobreponha
    expect((await erroDe(painel.query('CREATE SCHEMA sombra'))).code).toBe('42501');
    expect((await dono.query('SELECT upp_aceita_pessoas_ficticias() AS v')).rows[0].v).toBe(false);
  });
});

describe('Quebra de vidro (Q9): ramo isolado do gatilho', () => {
  const comMarcador = async (c: pg.Client, fn: () => Promise<unknown>, operador = 'Operador Teste') => {
    await c.query('BEGIN');
    try {
      await c.query("SELECT set_config('upp.quebra_de_vidro', 'sim', true), set_config('upp.quebra_de_vidro_operador', $1, true)", [operador]);
      await fn();
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    }
  };

  it('upp_dono com marcador e com MASTER vigente: aceito e grava o responsável "quebra de vidro: <operador>"', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    await comMarcador(dono, () => inserir(dono, 'pessoa-n', 'CONCEDER', null, 'marcador do gatilho'));
    const r = (await dono.query("SELECT responsavel, responsavel_pessoa_id FROM upp_role_grants WHERE pessoa_id = 'pessoa-n'")).rows[0];
    expect(r).toEqual({ responsavel: 'quebra de vidro: Operador Teste', responsavel_pessoa_id: null });
    expect((await dono.query('SELECT count(*)::int n FROM upp_masters_vigentes_efetivos()')).rows[0].n).toBe(2);
  });

  it('upp_dono SEM marcador e com MASTER vigente: recusado', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    expect((await erroDe(inserir(dono, 'pessoa-n', 'CONCEDER', null, 'Operador'))).message).toBe('RESPONSAVEL_NAO_MASTER');
  });

  it('painel_app COM o marcador: recusado pelo gatilho (não é o dono)', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    const e = await erroDe(
      comoPainel(painel, async () => {
        await painel.query("SELECT set_config('upp.quebra_de_vidro', 'sim', true), set_config('upp.quebra_de_vidro_operador', 'Fulano', true)");
        await inserir(painel, 'pessoa-n', 'CONCEDER', null, 'Fulano');
      }),
    );
    expect(e.message).toBe('RESPONSAVEL_NAO_MASTER');
    expect((await dono.query('SELECT count(*)::int n FROM upp_role_grants')).rows[0].n).toBe(1);
  });

  it('só CONCEDER: REVOGAR com o marcador continua recusado; operador inválido recusado; duplicata recusada', async () => {
    await doisMasters();
    expect((await erroDe(comMarcador(dono, () => inserir(dono, 'pessoa-q', 'REVOGAR', null, 'marcador')))).message).toBe('RESPONSAVEL_NAO_MASTER');
    expect((await erroDe(comMarcador(dono, () => inserir(dono, 'pessoa-n', 'CONCEDER', null, 'marcador'), '  '))).message).toBe('QUEBRA_DE_VIDRO_OPERADOR_INVALIDO');
    expect((await erroDe(comMarcador(dono, () => inserir(dono, 'pessoa-n', 'CONCEDER', null, 'marcador'), 'a\nb'))).message).toBe('QUEBRA_DE_VIDRO_OPERADOR_INVALIDO');
    expect((await erroDe(comMarcador(dono, () => inserir(dono, 'pessoa-n', 'CONCEDER', null, 'marcador'), 'x'.repeat(181)))).message).toBe('QUEBRA_DE_VIDRO_OPERADOR_INVALIDO');
    // CONCEDER a quem já é MASTER continua recusado dentro do ramo
    expect((await erroDe(comMarcador(dono, () => inserir(dono, 'pessoa-q', 'CONCEDER', null, 'marcador')))).message).toBe('MASTER_JA_CONCEDIDO');
  });

  it('o prefixo "quebra de vidro:" é reservado: texto forjado por outro caminho é recusado', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    const e = await erroDe(
      comoPainel(painel, () => inserir(painel, 'pessoa-q', 'CONCEDER', 'pessoa-p', 'Quebra de Vidro: forjado')),
    );
    expect(e.message).toBe('RESPONSAVEL_RESERVADO');
    const e2 = await erroDe(inserir(dono, 'pessoa-r', 'CONCEDER', null, 'quebra de vidro: forjado'));
    expect(e2.message).toBe('RESPONSAVEL_RESERVADO');
  });
});

describe('Endurecimento da 0047a (SEC-D4, SEC-D5, SEC-D7)', () => {
  it('SEC-D4: prefixo reservado não se contorna com espaço inicial, espaço duplo, NBSP nem caixa; "operador:" só vale sem responsável', async () => {
    await doisMasters();
    for (const texto of [' Quebra de vidro: x', 'quebra  de   vidro:x', 'QUEBRA\u00a0DE VIDRO : x', '\u2003quebra de vidro: x', 'operador: forjado', ' Operador : forjado']) {
      const e = await erroDe(comoPainel(painel, () => inserir(painel, 'pessoa-forjada', 'CONCEDER', 'pessoa-p', texto)));
      expect(e.message, texto).toBe('RESPONSAVEL_RESERVADO');
    }
    const d = await erroDe(inserir(dono, 'pessoa-forjada', 'CONCEDER', null, ' quebra de vidro: x'));
    expect(d.message).toBe('RESPONSAVEL_RESERVADO');
    // nome comum de responsável segue valendo
    await pelaApi(painel, 'pessoa-r', 'CONCEDER', 'pessoa-p');
  });

  it('SEC-D5: função SECURITY DEFINER do dono, chamada por painel_app, não aciona a quebra de vidro (session_user)', async () => {
    await bootstrapDireto(dono, 'pessoa-p');
    await dono.query(`CREATE FUNCTION public.t_forja() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
      BEGIN
        PERFORM set_config('upp.quebra_de_vidro', 'sim', true);
        PERFORM set_config('upp.quebra_de_vidro_operador', 'Fulano', true);
        INSERT INTO public.upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo)
          VALUES ('pessoa-forjada', 'R', 'CONCEDER', 'MASTER', NULL, 'marcador', 'motivo ok');
      END $$`);
    await dono.query('GRANT EXECUTE ON FUNCTION public.t_forja() TO painel_app');
    const e = await erroDe(comoPainel(painel, () => painel.query('SELECT public.t_forja()')));
    expect(e.message).toBe('RESPONSAVEL_NAO_MASTER');
    // controle: o mesmo caminho como o próprio dono (session_user = dono) é o ramo legítimo
    await dono.query('SELECT public.t_forja()');
    expect((await dono.query("SELECT responsavel FROM upp_role_grants WHERE pessoa_id = 'pessoa-forjada'")).rows[0].responsavel).toBe('quebra de vidro: Fulano');
  });

  it('SEC-D5: PUBLIC e painel_app sem CREATE em public; catálogo: nenhuma função SECURITY DEFINER toca o livro e só a lista conhecida usa EXECUTE dinâmico', async () => {
    const r = await dono.query(`SELECT has_schema_privilege('painel_app', 'public', 'CREATE') AS app, has_schema_privilege('motor_app', 'public', 'CREATE') AS motor`);
    expect(r.rows[0]).toEqual({ app: false, motor: false });
    expect((await dono.query(`SELECT count(*)::int n FROM pg_namespace WHERE nspname = 'public' AND nspacl::text ~ '(^|[{,])=[UC]*C'`)).rows[0].n).toBe(0);
    const defs = (
      await dono.query(
        `SELECT p.proname, p.prosrc ~* 'upp_role_grants' AS toca, p.prosrc ~* '\\mEXECUTE\\M' AS dinamico FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.prosecdef AND n.nspname = 'public'`,
      )
    ).rows;
    expect(defs.length).toBeGreaterThan(0);
    expect(defs.filter((d) => d.toca).map((d) => d.proname)).toEqual([]);
    const dinamicas = defs.filter((d) => d.dinamico).map((d) => d.proname);
    expect(dinamicas).toEqual(['expurgar_vencidos']); // lista fechada de tabelas (0043); qualquer outra exige revisão appsec
  });

  it('SEC-D7: violação de CHECK como painel_app não devolve DETAIL (a linha, com a pessoa, não vaza)', async () => {
    await doisMasters();
    const e = await erroDe(
      comoPainel(painel, () => painel.query(`INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo)
                                              VALUES ('zz-pessoa-secreta-9', 'R', 'CONCEDER', 'MASTER', 'pessoa-p', 'Resp', 'ab')`)),
    );
    expect(e.code).toBe('23514');
    expect(e.detail).toBeUndefined();
    expect(JSON.stringify([e.message, e.hint, e.where])).not.toContain('zz-pessoa-secreta-9');
  });
});
