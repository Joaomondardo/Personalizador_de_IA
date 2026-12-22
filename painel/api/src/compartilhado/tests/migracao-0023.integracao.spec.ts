// Migração 0023 (saudação e encerramento dos Gestores, DEV-364 E4.2, 22/12/2026): só dados. O banco tem todas as migrações anteriores e o
// catálogo como o servidor o tem: os Gestores com a sugestão do tom deles. Bancos DESCARTÁVEIS.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

type Linha = Record<string, any>;
interface Perfil {
  chave: string;
  padroes: { identidade: Record<string, unknown>; [k: string]: unknown };
  [k: string]: unknown;
}
interface Seed {
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  perfisDeProducao(): Perfil[];
  idFixo(nome: string): string;
}

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const M0023 = '0023_apresentacao_dos_gestores';
const ANTERIORES = readdirSync(pastaMigracoes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0023).map((d) => d.name).sort();

// Copiados à mão: o teste não lê o seed, para pegar um erro em um dos dois.
const APROVADO = { saudacao: 'Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?', encerramento: '' };
const ANTES: Record<string, { saudacao: string; encerramento: string }> = {
  'catalogo-gestor': { saudacao: 'Olá. Sou {{nome}}, da {{empresa}}. Em que posso ajudar?', encerramento: 'A {{empresa}} agradece o contato. Até logo.' },
  'catalogo-gestor-relatorios': { saudacao: 'Olá! Eu sou {{nome}}, da {{empresa}}. Será um prazer atender você. Como posso ajudar?', encerramento: 'Foi um prazer ajudar você. A {{empresa}} agradece o contato. Até logo!' },
};
const GESTORES = Object.keys(ANTES);

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const perfis = async (c: pg.Client): Promise<Linha[]> => (await c.query(`SELECT * FROM agent_profiles ORDER BY id`)).rows;
const identidadeDe = async (c: pg.Client, chave: string) => (await perfis(c)).find((l) => l.id === idDe(chave))!.padroes.identidade;

async function servidorNaAnterior(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES) await c.query(sql(m));
  const lista = seed.perfisDeProducao().map((p) => (ANTES[p.chave] ? { ...p, padroes: { ...p.padroes, identidade: { ...p.padroes.identidade, ...ANTES[p.chave] } } } : p));
  await seed.inserirPerfis(c, lista, { todasEmpresas: false });
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0023 sobre o catálogo do servidor', () => {
  it('texto padrão: os dois Gestores ganham a saudação aprovada e o encerramento vazio, nada mais muda, e rodar de novo não muda nada', async () => {
    const c = await servidorNaAnterior();
    const antes = await perfis(c);
    await c.query(sql(M0023));
    const depois = await perfis(c);
    for (const a of antes) {
      const d = depois.find((l) => l.id === a.id)!;
      if (!GESTORES.some((g) => idDe(g) === a.id)) {
        expect(d, a.nome).toEqual(a);
        continue;
      }
      expect(d, a.nome).toEqual({ ...a, atualizado_em: d.atualizado_em, padroes: { ...a.padroes, identidade: { ...a.padroes.identidade, ...APROVADO } } });
    }
    await c.query(sql(M0023));
    expect(await perfis(c)).toEqual(depois);
  }, 120_000);

  it('texto que a Upp editou fica, campo a campo; modelo sem a identidade não ganha nada', async () => {
    const c = await servidorNaAnterior();
    const editar = (chave: string, campo: string, valor: string) =>
      c.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, $2::text[], to_jsonb($3::text)) WHERE id = $1`, [idDe(chave), ['identidade', campo], valor]);
    await editar('catalogo-gestor', 'saudacao', 'Oi! Sou {{nome}}, da Upp.');
    // Um espaço a mais já é texto editado.
    await editar('catalogo-gestor-relatorios', 'encerramento', `${ANTES['catalogo-gestor-relatorios']!.encerramento} `);
    await c.query(sql(M0023));
    expect(await identidadeDe(c, 'catalogo-gestor')).toMatchObject({ saudacao: 'Oi! Sou {{nome}}, da Upp.', encerramento: '' });
    expect(await identidadeDe(c, 'catalogo-gestor-relatorios')).toMatchObject({ saudacao: APROVADO.saudacao, encerramento: `${ANTES['catalogo-gestor-relatorios']!.encerramento} ` });

    const d = await servidorNaAnterior();
    await d.query(`UPDATE agent_profiles SET padroes = padroes - 'identidade' WHERE id = $1`, [idDe('catalogo-gestor')]);
    await d.query(sql(M0023));
    expect((await perfis(d)).find((l) => l.id === idDe('catalogo-gestor'))!.padroes).not.toHaveProperty('identidade');
  }, 180_000);

  it('agente já criado não muda', () => {
    const comandos = sql(M0023).replace(/--.*$/gm, '');
    expect([...comandos.matchAll(/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+(?:public\.)?(\w+)/g)].map((m) => m[1])).toEqual(expect.arrayContaining(['agent_profiles']));
    expect(comandos).not.toMatch(/\b(agents|agent_versions|draft_revisions|test_snapshots)\b/);
  });

  it('em banco novo o seed já traz os mesmos textos', () => {
    for (const chave of GESTORES) expect(seed.perfisDeProducao().find((p) => p.chave === chave)!.padroes.identidade, chave).toMatchObject(APROVADO);
  });
});
