// Migração 0012 (GA-1): só dados. Acrescenta a habilidade "Ler o que os agentes de IA fizeram" ao catálogo do servidor e aos dois Gestores
// (o bootstrap não altera perfil que já existe). Não toca agentes, versões nem snapshots. Bancos DESCARTÁVEIS, migrações na ordem.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

interface Perfil {
  chave: string;
  habilidades: Record<string, string>;
  padroes: Record<string, any>;
}
interface Seed {
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<Record<string, number>>;
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  perfisDeProducao(): Perfil[];
  catalogoHabilidades(o: { apenasImplementadas: boolean }): Array<Record<string, unknown>>;
  idFixo(nome: string): string;
}
type Linha = Record<string, any>;

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const M0012 = '0012_gestores_leem_os_agentes';
const ANTERIORES = readdirSync(pastaMigracoes).filter((d) => /^\d{4}_/.test(d) && d < '0012').sort();
const LER = 'ler_atividade_agentes';
const GESTORES = ['catalogo-gestor', 'catalogo-gestor-relatorios'];

const TENANT = '00000000-0000-4000-8000-0000000012a1';
const PESSOA = '00000000-0000-4000-8000-0000000012c1';
const AGENTE = '00000000-0000-4000-8000-000000001201';
const VERSAO = '00000000-0000-4000-8000-000000001220';
const INTOCAVEIS = ['agents', 'agent_versions', 'test_snapshots', 'draft_revisions'];

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const perfis = async (c: pg.Client): Promise<Linha[]> => (await c.query('SELECT * FROM agent_profiles ORDER BY id')).rows;
const perfilDe = async (c: pg.Client, chave: string): Promise<Linha> => (await perfis(c)).find((p) => p.id === idDe(chave))!;
const skills = async (c: pg.Client): Promise<Linha[]> => (await c.query('SELECT * FROM skills ORDER BY chave')).rows;
const conteudo = async (c: pg.Client) => {
  const saida: Record<string, Linha[]> = {};
  for (const t of INTOCAVEIS) saida[t] = (await c.query(`SELECT * FROM ${t} ORDER BY id`)).rows;
  return saida;
};
async function banco(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES) await c.query(sql(m));
  return c;
}

/** Como no servidor: os perfis gravados antes de a habilidade existir. `mudar` simula edição da Upp. */
async function comoNoServidor(mudar: (p: Perfil) => Perfil = (p) => p): Promise<pg.Client> {
  const c = await banco();
  const antigos = seed.perfisDeProducao().map((p) => {
    const { [LER]: _nova, ...habilidades } = p.habilidades;
    const ativas = (p.padroes.habilidades.ativas as string[]).filter((h) => h !== LER);
    return mudar({ ...p, habilidades, padroes: { ...p.padroes, habilidades: { ...p.padroes.habilidades, ativas } } });
  });
  await seed.inserirPerfis(c, antigos, { todasEmpresas: true });
  await c.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0012', now())`, [TENANT]);
  const config = JSON.stringify({ identidade: { nome: 'Gestor' }, habilidades: { ativas: ['consultar_base'] } });
  await c.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em) VALUES ($1, $2, $3, 'Gestor', $4, 'hash', $5, now())`,
    [AGENTE, TENANT, idDe('catalogo-gestor'), config, PESSOA],
  );
  await c.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome) VALUES ($1, $2, $3, 1, $4, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AGENTE, TENANT, config, PESSOA],
  );
  await c.query(`INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES (gen_random_uuid(), $1, $2, 'h', $3, 'prompt', '{}')`, [AGENTE, TENANT, config]);
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = {
    aplicarCatalogoBase: base.aplicarCatalogoBase,
    inserirPerfis: base.inserirPerfis,
    perfisDeProducao: dados.perfisDeProducao,
    catalogoHabilidades: dados.catalogoHabilidades,
    idFixo: dados.idFixo,
  };
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0012 sobre o banco do servidor', () => {
  let c: pg.Client;
  let antes: Linha[];
  let intocaveis: Record<string, Linha[]>;

  beforeAll(async () => {
    c = await comoNoServidor();
    antes = await perfis(c);
    intocaveis = await conteudo(c);
    await c.query(sql(M0012));
  }, 240_000);

  it('a habilidade entra no catálogo igual à do seed', async () => {
    const doSeed = seed.catalogoHabilidades({ apenasImplementadas: true }).find((h) => h.chave === LER)!;
    expect(doSeed).toBeDefined();
    expect((await skills(c)).find((s) => s.chave === LER)).toMatchObject({ ...doSeed, habilitada: true });
  });

  it.each(GESTORES)('%s fica com as habilidades do seed', async (chave) => {
    const p = await perfilDe(c, chave);
    const doSeed = seed.perfisDeProducao().find((x) => x.chave === chave)!;
    expect(p.habilidades).toEqual(doSeed.habilidades);
    expect(p.padroes).toEqual(doSeed.padroes);
  });

  it('só os dois Gestores mudam, e só nas habilidades', async () => {
    const ids = GESTORES.map(idDe);
    const depois = await perfis(c);
    expect(depois.filter((p) => !ids.includes(p.id))).toEqual(antes.filter((p) => !ids.includes(p.id)));
    const resto = (l: Linha) => ({ ...l, habilidades: null, atualizado_em: null, padroes: { ...l.padroes, habilidades: null } });
    expect(depois.map(resto)).toEqual(antes.map(resto));
  });

  it('não toca agentes, versões, snapshots de teste nem revisões', async () => {
    expect(intocaveis.agents).toHaveLength(1);
    expect(intocaveis.agent_versions).toHaveLength(1);
    expect(intocaveis.test_snapshots).toHaveLength(1);
    expect(await conteudo(c)).toEqual(intocaveis);
  });

  it('aplicada de novo, não muda nada, nem a data de atualização', async () => {
    const [p, s] = [await perfis(c), await skills(c)];
    await c.query(sql(M0012));
    expect(await perfis(c)).toEqual(p);
    expect(await skills(c)).toEqual(s);
    expect(await conteudo(c)).toEqual(intocaveis);
  });
});

describe('0012 em perfil que a Upp editou', () => {
  it('mantém as outras habilidades, os níveis e a ordem das ligadas', async () => {
    const c = await comoNoServidor((p) =>
      GESTORES.includes(p.chave)
        ? { ...p, habilidades: { consultar_base: 'leitura', transferir_para_equipe: 'edicao' }, padroes: { ...p.padroes, habilidades: { ativas: ['transferir_para_equipe', 'consultar_base'] } } }
        : p,
    );
    await c.query(sql(M0012));
    for (const chave of GESTORES) expect((await perfilDe(c, chave)).habilidades).toEqual({ consultar_base: 'leitura', transferir_para_equipe: 'edicao', [LER]: 'leitura' });
    expect((await perfilDe(c, 'catalogo-gestor')).padroes.habilidades.ativas).toEqual(['transferir_para_equipe', 'consultar_base', LER]);
    expect((await perfilDe(c, 'catalogo-gestor-relatorios')).padroes.habilidades.ativas).toEqual(['transferir_para_equipe', 'consultar_base']);
  });
});

describe('0012 em instalação nova', () => {
  it('o bootstrap que roda depois completa o catálogo, e a migração não tem o que mudar', async () => {
    const c = await banco();
    await c.query(sql(M0012));
    expect((await skills(c)).map((s) => s.chave)).toEqual([LER]);
    await seed.aplicarCatalogoBase(c, { apenasImplementadas: true });
    const [p, s] = [await perfis(c), await skills(c)];
    expect(s).toHaveLength(seed.catalogoHabilidades({ apenasImplementadas: true }).length);
    await c.query(sql(M0012));
    expect(await perfis(c)).toEqual(p);
    expect(await skills(c)).toEqual(s);
  });
});
