// Migração 0021, parte de dados: "Ler os números do atendimento" entra no catálogo do servidor e nos dois Gestores (o bootstrap não altera perfil que
// já existe). Não toca agentes, versões, snapshots nem revisões. Bancos DESCARTÁVEIS, migrações na ordem.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { conectar, FabricaDeBancos } from '../../modulos/acesso/tests/banco-descartavel';

interface Perfil {
  chave: string;
  habilidades: Record<string, string>;
  padroes: Record<string, any>;
}
type Linha = Record<string, any>;
const raiz = join(__dirname, '..', '..', '..');
const pasta = join(raiz, 'prisma', 'migrations');
const sql = (nome: string) => readFileSync(join(pasta, nome, 'migration.sql'), 'utf8');
const M0021 = '0021_numeros_do_atendimento';
/** Só os dados: as tabelas não podem ser criadas duas vezes. */
const DADOS = () => sql(M0021).split('-- ---------- dados ----------')[1]!;
const LER = 'ler_numeros_atendimento';
const [RELATORIOS, ATENDIMENTO] = ['catalogo-gestor-relatorios', 'catalogo-gestor'];
const TENANT = '00000000-0000-4000-8000-0000000021b1';
const AGENTE = '00000000-0000-4000-8000-0000000021b2';
const INTOCAVEIS = ['agents', 'agent_versions', 'test_snapshots', 'draft_revisions'];

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: {
  aplicarCatalogoBase(c: pg.Client, o: { apenasImplementadas: boolean }): Promise<unknown>;
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  perfisDeProducao(): Perfil[];
  catalogoHabilidades(o: { apenasImplementadas: boolean }): Linha[];
  idFixo(nome: string): string;
};
const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const ler = async (c: pg.Client, tabela: string, ordem = 'id'): Promise<Linha[]> => (await c.query(`SELECT * FROM ${tabela} ORDER BY ${ordem}`)).rows;
const intocaveis = async (c: pg.Client) => Promise.all(INTOCAVEIS.map((t) => ler(c, t)));
const doSeed = (chave: string) => seed.perfisDeProducao().find((p) => p.chave === chave)!;

async function banco(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of readdirSync(pasta).filter((d) => /^\d{4}_/.test(d) && d < M0021).sort()) await c.query(sql(m));
  return c;
}
/** Os perfis como estavam no servidor antes de a habilidade existir. */
async function comoNoServidor(mudar: (p: Perfil) => Perfil = (p) => p): Promise<pg.Client> {
  const c = await banco();
  const antigos = seed.perfisDeProducao().map((p) => {
    const { [LER]: _nova, ...habilidades } = p.habilidades;
    const ativas = (p.padroes.habilidades.ativas as string[]).filter((h) => h !== LER);
    return mudar({ ...p, habilidades, padroes: { ...p.padroes, habilidades: { ...p.padroes.habilidades, ativas } } });
  });
  await seed.inserirPerfis(c, antigos, { todasEmpresas: true });
  const config = JSON.stringify({ habilidades: { ativas: ['consultar_base'] } });
  await c.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0021', now())`, [TENANT]);
  await c.query(`INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em) VALUES ($1, $2, $3, 'Gestor', $4, 'hash', $1, now())`, [AGENTE, TENANT, idDe(ATENDIMENTO!), config]);
  await c.query(`INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome) VALUES (gen_random_uuid(), $1, $2, 1, $3, 'p', '{}', 'h1', 'v1', $1, 'Autor')`, [AGENTE, TENANT, config]);
  await c.query(`INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES (gen_random_uuid(), $1, $2, 'h', $3, 'p', '{}')`, [AGENTE, TENANT, config]);
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all(['catalogo-base.mjs', 'seed-dados.mjs'].map((a) => import(pathToFileURL(join(raiz, 'scripts', 'lib', a)).href)));
  seed = { ...base, ...dados };
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0021 (dados) sobre o banco do servidor', () => {
  let c: pg.Client;
  let antes: Linha[];
  let fixos: Linha[][];
  beforeAll(async () => {
    c = await comoNoServidor();
    antes = await ler(c, 'agent_profiles');
    fixos = await intocaveis(c);
    await c.query(sql(M0021));
  }, 240_000);

  it('a habilidade entra no catálogo igual à do seed', async () => {
    const esperada = seed.catalogoHabilidades({ apenasImplementadas: true }).find((h) => h.chave === LER)!;
    expect((await ler(c, 'skills', 'chave')).find((s) => s.chave === LER)).toMatchObject({ ...esperada, habilitada: true });
  });

  it('os dois Gestores ficam como no seed (travada; já ligada só no de Atendimento) e os outros perfis não mudam', async () => {
    const depois = await ler(c, 'agent_profiles');
    for (const chave of [RELATORIOS!, ATENDIMENTO!]) {
      const p = depois.find((x) => x.id === idDe(chave))!;
      expect(p.habilidades[LER]).toBe('leitura');
      expect([p.habilidades, p.padroes]).toEqual([doSeed(chave).habilidades, doSeed(chave).padroes]);
      expect(p.padroes.habilidades.ativas.includes(LER)).toBe(chave === ATENDIMENTO);
    }
    const outros = (l: Linha[]) => l.filter((p) => ![idDe(RELATORIOS!), idDe(ATENDIMENTO!)].includes(p.id));
    expect(outros(depois)).toEqual(outros(antes));
  });

  it('não toca agentes, versões, snapshots de teste nem revisões', async () => {
    expect(fixos.slice(0, 3).map((l) => l.length)).toEqual([1, 1, 1]);
    expect(await intocaveis(c)).toEqual(fixos);
  });

  it('aplicada de novo, não muda nada, nem a data de atualização', async () => {
    const foto = async () => [await ler(c, 'agent_profiles'), await ler(c, 'skills', 'chave'), await intocaveis(c)];
    const primeira = await foto();
    await c.query(DADOS());
    expect(await foto()).toEqual(primeira);
  });
});

it('perfil que a Upp editou: mantém as outras habilidades, os níveis e a ordem; o nível que ela já deu não muda', async () => {
  const c = await comoNoServidor((p) => {
    if (p.chave === ATENDIMENTO) return { ...p, habilidades: { consultar_base: 'leitura' }, padroes: { ...p.padroes, habilidades: { ativas: ['transferir_para_equipe', 'consultar_base'] } } };
    return p.chave === RELATORIOS ? { ...p, habilidades: { [LER]: 'oculto' } } : p;
  });
  await c.query(sql(M0021));
  const perfis = await ler(c, 'agent_profiles');
  const [a, r] = [ATENDIMENTO!, RELATORIOS!].map((k) => perfis.find((p) => p.id === idDe(k))!);
  expect([a!.habilidades, a!.padroes.habilidades.ativas]).toEqual([{ consultar_base: 'leitura', [LER]: 'leitura' }, ['transferir_para_equipe', 'consultar_base', LER]]);
  expect(r!.habilidades).toEqual({ [LER]: 'oculto' });
}, 60_000);

it('instalação nova: o bootstrap que roda depois completa o catálogo, e a migração não tem o que mudar', async () => {
  const c = await banco();
  await c.query(sql(M0021));
  await seed.aplicarCatalogoBase(c, { apenasImplementadas: true });
  const foto = async () => [await ler(c, 'agent_profiles'), await ler(c, 'skills', 'chave')];
  const primeira = await foto();
  expect(primeira[1]).toHaveLength(seed.catalogoHabilidades({ apenasImplementadas: true }).length);
  await c.query(DADOS());
  expect(await foto()).toEqual(primeira);
}, 60_000);
