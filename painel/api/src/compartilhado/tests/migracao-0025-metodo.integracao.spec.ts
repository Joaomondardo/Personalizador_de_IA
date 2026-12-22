// Migração 0025 ("Método" de SDR, Suporte e Recepcionista, DEV-361 E1.1, 22/12/2026): só dados. O banco tem todas as migrações anteriores e o
// catálogo como o servidor o tem: todos os modelos com o método vazio. Bancos DESCARTÁVEIS.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

type Linha = Record<string, any>;
interface Perfil {
  chave: string;
  metodo: string;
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
const M0025 = '0025_metodo_dos_agentes';
const ANTERIORES = readdirSync(pastaMigracoes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0025).map((d) => d.name).sort();

// O texto aprovado está no documento: o teste confere o seed e a migração contra ele, para pegar um erro em um dos dois.
const documento = readFileSync(join(__dirname, '..', '..', '..', '..', '..', 'docs', 'especificacoes', 'metodo-dos-agentes.md'), 'utf8').replace(/\r\n/g, '\n');
const APROVADO: Record<string, string> = Object.fromEntries([...documento.matchAll(/\(`(catalogo-[a-z]+)`\)\n\n```\n([\s\S]*?)\n```/g)].map((m) => [m[1]!, m[2]!]));
const MODELOS = ['catalogo-recepcionista', 'catalogo-sdr', 'catalogo-suporte'];

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const perfis = async (c: pg.Client): Promise<Linha[]> => (await c.query(`SELECT * FROM agent_profiles ORDER BY id`)).rows;

async function servidorNaAnterior(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES) await c.query(sql(m));
  await seed.inserirPerfis(c, seed.perfisDeProducao().map((p) => ({ ...p, metodo: '' })), { todasEmpresas: false });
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

describe('0025 sobre o catálogo do servidor', () => {
  it('os três modelos ganham o método aprovado, nada mais muda, e rodar de novo não muda nada', async () => {
    expect(Object.keys(APROVADO).sort()).toEqual(MODELOS);
    const c = await servidorNaAnterior();
    const antes = await perfis(c);
    await c.query(sql(M0025));
    const depois = await perfis(c);
    for (const a of antes) {
      const d = depois.find((l) => l.id === a.id)!;
      const chave = MODELOS.find((m) => idDe(m) === a.id);
      expect(d, a.nome).toEqual(chave ? { ...a, atualizado_em: d.atualizado_em, metodo: APROVADO[chave] } : a);
    }
    await c.query(sql(M0025));
    expect(await perfis(c)).toEqual(depois);
  }, 120_000);

  it('método que a Upp já escreveu fica como está', async () => {
    const c = await servidorNaAnterior();
    await c.query(`UPDATE agent_profiles SET metodo = 'Texto da Upp.' WHERE id = $1`, [idDe('catalogo-sdr')]);
    await c.query(sql(M0025));
    const linhas = await perfis(c);
    expect(linhas.find((l) => l.id === idDe('catalogo-sdr'))!.metodo).toBe('Texto da Upp.');
    expect(linhas.find((l) => l.id === idDe('catalogo-suporte'))!.metodo).toBe(APROVADO['catalogo-suporte']);
  }, 120_000);

  it('só os modelos mudam: nenhum agente nem versão', () => {
    const comandos = sql(M0025).replace(/--.*$/gm, '');
    expect([...comandos.matchAll(/\b(?:UPDATE|INSERT INTO|DELETE FROM)\s+(?:public\.)?(\w+)/g)].map((m) => m[1])).toEqual(['agent_profiles', 'agent_profiles', 'agent_profiles']);
  });

  it('em banco novo o seed já grava os mesmos textos, e os outros modelos seguem sem método', async () => {
    const c = await conectar((await fabrica.vazio()).urlDono);
    abertos.push(c);
    for (const m of [...ANTERIORES, M0025]) await c.query(sql(m));
    await seed.inserirPerfis(c, seed.perfisDeProducao(), { todasEmpresas: false });
    for (const l of await perfis(c)) {
      const chave = MODELOS.find((m) => idDe(m) === l.id);
      expect(l.metodo, l.nome).toBe(chave ? APROVADO[chave] : '');
    }
  }, 120_000);
});
