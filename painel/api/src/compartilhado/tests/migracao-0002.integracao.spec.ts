// Migração 0002 (catálogo e cards da base): sobe um banco que já tinha só a 0001_inicial e o bootstrap de 794fc5c (o caso do servidor em
// produção desde 18/12) para o esquema E os dados da main. Bancos DESCARTÁVEIS; as migrações são aplicadas aqui, na ordem, como o
// `prisma migrate deploy`, e o bootstrap é o de produção (`aplicarCatalogoBase` com `apenasImplementadas`).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

interface Perfil {
  chave: string;
  nome: string;
  descricao: string;
  funcao: string;
  padroes: unknown;
  permissoes: unknown;
  habilidades: unknown;
  limites: unknown;
}
interface Seed {
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<unknown>;
  perfisDeProducao(): Perfil[];
  idFixo(nome: string): string;
  REGRAS_PROTEGIDAS: unknown;
}

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const OBRIGATORIOS_FIXOS = ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'];
const PADRAO = ['atendimento-geral', 'pre-vendas'];

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let atualizado: pg.Client; // 0001 + bootstrap de 794fc5c + 0002 + bootstrap da main
let editado: pg.Client; // igual, mas a Upp editou o pre-vendas antes da 0002
let novo: pg.Client; // instalação nova da main

async function abrirVazio(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  return c;
}

/** O INSERT de perfis do bootstrap de 794fc5c (scripts/lib/catalogo-base.mjs daquela versão: sem as colunas do catálogo). */
async function bootstrapAntigo(c: pg.Client): Promise<void> {
  for (const p of seed.perfisDeProducao().filter((x) => PADRAO.includes(x.chave))) {
    await c.query(
      `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, atualizado_em)
       VALUES ($1, $2, $3, $4, 'português do Brasil', $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, true, $10, now())
       ON CONFLICT DO NOTHING`,
      [seed.idFixo(`perfil:${p.chave}`), p.nome, p.descricao, p.funcao, JSON.stringify(seed.REGRAS_PROTEGIDAS), JSON.stringify(p.padroes),
        JSON.stringify(p.permissoes), JSON.stringify(p.habilidades), JSON.stringify(p.limites), false],
    );
  }
}

async function catalogo(c: pg.Client) {
  const r = await c.query(`SELECT id, situacao_catalogo::text AS situacao, objetivos, obrigatorios, cards_base FROM agent_profiles ORDER BY id`);
  return r.rows;
}
const doPerfil = async (c: pg.Client, chave: string) =>
  (await c.query(`SELECT situacao_catalogo::text AS situacao, objetivos, obrigatorios, cards_base, descricao FROM agent_profiles WHERE id = $1`, [seed.idFixo(`perfil:${chave}`)])).rows[0];

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { aplicarCatalogoBase: base.aplicarCatalogoBase, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo, REGRAS_PROTEGIDAS: dados.REGRAS_PROTEGIDAS };
  await fabrica.iniciar();

  atualizado = await abrirVazio();
  editado = await abrirVazio();
  for (const c of [atualizado, editado]) {
    await c.query(sql('0001_inicial'));
    await bootstrapAntigo(c);
    await c.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ('00000000-0000-4000-8000-0000000000a1', 'Conta', 'conta-0002', now())`);
  }
  // Edição da Upp pela API (o Prisma muda atualizado_em).
  await editado.query(`UPDATE agent_profiles SET descricao = 'Editado pela Upp', atualizado_em = now() + interval '1 minute' WHERE id = $1`, [seed.idFixo('perfil:pre-vendas')]);
  for (const c of [atualizado, editado]) {
    await c.query(sql('0002_catalogo_e_cards_da_base'));
    await seed.aplicarCatalogoBase(c, { apenasImplementadas: true });
  }

  novo = await conectar((await fabrica.novo()).urlDono);
  abertos.push(novo);
  await seed.aplicarCatalogoBase(novo, { apenasImplementadas: true });
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0002 sobre o banco do servidor (0001 + bootstrap de 794fc5c)', () => {
  it('cria o tipo SituacaoCatalogo e as colunas novas; tenants perde limite_agentes', async () => {
    const colunas = async (tabela: string) =>
      (await atualizado.query<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`, [tabela])).rows.map((r) => r.c);
    const tipo = await atualizado.query(`SELECT enumlabel FROM pg_enum WHERE enumtypid = 'public."SituacaoCatalogo"'::regtype ORDER BY enumsortorder`);
    expect(tipo.rows.map((r) => r.enumlabel)).toEqual(['RASCUNHO', 'PUBLICADO']);
    expect(await colunas('agent_profiles')).toEqual(expect.arrayContaining(['situacao_catalogo', 'objetivos', 'obrigatorios', 'cards_base']));
    expect(await colunas('knowledge_items')).toContain('card_id');
    expect(await colunas('tenants')).not.toContain('limite_agentes');
  });

  it('com o bootstrap da main, o catálogo inteiro (os 2 perfis padrão e os modelos) fica igual ao de uma instalação nova', async () => {
    // Frente P: a instalação nova traz o objetivo "Qualificar e orientar interessados" (com a pergunta de preço) no Pré-vendas. O bootstrap
    // de produção não altera perfil que já existe (ON CONFLICT DO NOTHING) e a 0005 não grava texto PROPOSTA no catálogo: no servidor esse
    // objetivo é criado pela Upp na tela do catálogo. Fora essa lista, o resto do catálogo tem de ser igual.
    const semObjetivoNovoDoPreVendas = (await catalogo(novo)).map((p) => (p.id === seed.idFixo('perfil:pre-vendas') ? { ...p, objetivos: [] } : p));
    expect(await catalogo(atualizado)).toEqual(semObjetivoNovoDoPreVendas);
    for (const chave of PADRAO) {
      expect(await doPerfil(atualizado, chave)).toMatchObject({ situacao: 'PUBLICADO', objetivos: [], obrigatorios: OBRIGATORIOS_FIXOS, cards_base: [] });
    }
  });

  it('perfil padrão que a Upp editou não é tocado: fica com os padrões vazios da coluna', async () => {
    expect(await doPerfil(editado, 'pre-vendas')).toEqual({ situacao: 'RASCUNHO', objetivos: [], obrigatorios: [], cards_base: [], descricao: 'Editado pela Upp' });
    expect(await doPerfil(editado, 'atendimento-geral')).toMatchObject({ situacao: 'PUBLICADO', obrigatorios: OBRIGATORIOS_FIXOS });
  });

  it('perfil novo depois da 0002 nasce com os padrões da main (RASCUNHO, listas vazias)', async () => {
    await atualizado.query(
      `INSERT INTO agent_profiles (id, nome, funcao, regras_protegidas, padroes, permissoes, habilidades, limites, atualizado_em)
       VALUES ('00000000-0000-4000-8000-000000000002', 'Perfil novo', 'atender', '[]', '{}', '{}', '{}', '{}', now())`,
    );
    const r = await atualizado.query(`SELECT situacao_catalogo::text AS s, objetivos, obrigatorios, cards_base FROM agent_profiles WHERE nome = 'Perfil novo'`);
    expect(r.rows[0]).toEqual({ s: 'RASCUNHO', objetivos: [], obrigatorios: [], cards_base: [] });
  });

  it('a conta que já existia continua lá', async () => {
    expect((await atualizado.query(`SELECT count(*)::int AS n FROM tenants WHERE company = 'conta-0002'`)).rows[0].n).toBe(1);
  });
});
