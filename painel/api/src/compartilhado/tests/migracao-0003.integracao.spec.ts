// Migração 0003 (cards dos 4 modelos em rascunho): o servidor aplicou a 0002 e o bootstrap da main de 43d70cf, que gravou Vendedor,
// Customer Success, Suporte e Gestor de Atendimento com `cards_base` vazio. Como o bootstrap não atualiza linha que já existe, é a 0003
// que leva os cards até lá. Bancos DESCARTÁVEIS; as migrações são aplicadas aqui, na ordem, como o `prisma migrate deploy`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

interface Card {
  id: string;
  obrigatorio: boolean;
}
interface Perfil {
  chave: string;
  nome: string;
  cardsBase: Card[];
}
interface Seed {
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<{ agent_profiles: number }>;
  inserirPerfis(c: pg.Client, lista: Perfil[], o: { todasEmpresas: boolean }): Promise<number>;
  perfisDeProducao(o?: { comDemonstracao?: boolean }): Perfil[];
  idFixo(nome: string): string;
}

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const M0003 = '0003_cards_dos_modelos_em_rascunho';
const EM_RASCUNHO = ['catalogo-vendedor', 'catalogo-customer-success', 'catalogo-suporte', 'catalogo-gestor'];
const CARD_DA_UPP = [{ id: 'da-upp', titulo: 'Card que a Upp escreveu', paraQueServe: '', exemplo: '', orientacoes: [], obrigatorio: false }];

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let servidor: pg.Client; // 0001 + 0002 + bootstrap de 43d70cf (4 modelos sem cards) + 0003 + bootstrap desta versão
let preenchido: pg.Client; // igual, mas a Upp pôs um card no Suporte antes da 0003
let novo: pg.Client; // instalação nova desta versão
let antes: Record<string, unknown>[]; // o catálogo do servidor logo antes da 0003

async function abrirVazio(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  return c;
}

/** O bootstrap de produção da main de 43d70cf: os mesmos perfis de hoje, com os 4 modelos em rascunho ainda sem cards. */
async function bootstrapDa0002(c: pg.Client): Promise<void> {
  await seed.inserirPerfis(c, seed.perfisDeProducao({ comDemonstracao: true }).map((p) => (EM_RASCUNHO.includes(p.chave) ? { ...p, cardsBase: [] } : p)), { todasEmpresas: false });
  await seed.aplicarCatalogoBase(c, { apenasImplementadas: true });
}

/** Tudo o que o bootstrap grava em cada perfil, menos as datas. */
async function catalogo(c: pg.Client): Promise<Record<string, unknown>[]> {
  const r = await c.query(
    `SELECT id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas,
            situacao_catalogo::text AS situacao, objetivos, obrigatorios, cards_base
       FROM agent_profiles ORDER BY id`,
  );
  return r.rows;
}
const cardsDe = async (c: pg.Client, chave: string) =>
  (await c.query<{ situacao: string; cards_base: Card[]; mudou: boolean }>(
    `SELECT situacao_catalogo::text AS situacao, cards_base, atualizado_em <> criado_em AS mudou FROM agent_profiles WHERE id = $1`,
    [seed.idFixo(`perfil:${chave}`)],
  )).rows[0];

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { aplicarCatalogoBase: base.aplicarCatalogoBase, inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();

  servidor = await abrirVazio();
  preenchido = await abrirVazio();
  for (const c of [servidor, preenchido]) {
    await c.query(sql('0001_inicial'));
    await c.query(sql('0002_catalogo_e_cards_da_base'));
    await bootstrapDa0002(c);
  }
  await preenchido.query(`UPDATE agent_profiles SET cards_base = $2::jsonb WHERE id = $1`, [seed.idFixo('perfil:catalogo-suporte'), JSON.stringify(CARD_DA_UPP)]);
  antes = await catalogo(servidor);
  for (const c of [servidor, preenchido]) {
    await c.query(sql(M0003));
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

describe('0003 sobre o banco do servidor (0002 + bootstrap de 43d70cf)', () => {
  it('o cenário é o do servidor: antes da 0003 os 4 modelos em rascunho existiam sem cards', () => {
    const ids = EM_RASCUNHO.map((chave) => seed.idFixo(`perfil:${chave}`));
    const linhas = antes.filter((l) => ids.includes(l.id as string));
    expect(linhas).toHaveLength(4);
    expect(linhas.map((l) => l.cards_base)).toEqual([[], [], [], []]);
  });

  it('os 8 modelos ficam iguais aos de uma instalação nova; os 2 perfis de demonstração que o servidor já tinha continuam lá', async () => {
    // G17 (b): instalação nova não recebe mais "Atendimento geral" e "Pré-vendas"; o bootstrap não apaga o que o servidor já tem.
    const demonstracao = ['atendimento-geral', 'pre-vendas'].map((chave) => seed.idFixo(`perfil:${chave}`));
    const instalacaoNova = await catalogo(novo);
    expect(instalacaoNova).toHaveLength(8);
    const doServidor = await catalogo(servidor);
    expect(doServidor.filter((l) => !demonstracao.includes(l.id as string))).toEqual(instalacaoNova);
    expect(doServidor.filter((l) => demonstracao.includes(l.id as string))).toEqual(antes.filter((l) => demonstracao.includes(l.id as string)));
  });

  it('os 4 modelos recebem os cards do seed e continuam em rascunho; o Gestor de Atendimento fica com 2', async () => {
    const esperado = Object.fromEntries(seed.perfisDeProducao().filter((p) => EM_RASCUNHO.includes(p.chave)).map((p) => [p.chave, p.cardsBase]));
    for (const chave of EM_RASCUNHO) {
      const linha = await cardsDe(servidor, chave);
      expect(linha.situacao, chave).toBe('RASCUNHO');
      expect(linha.cards_base, chave).toEqual(esperado[chave]);
    }
    expect(Object.fromEntries(await Promise.all(EM_RASCUNHO.map(async (chave) => [chave, (await cardsDe(servidor, chave)).cards_base.length])))).toEqual({
      'catalogo-vendedor': 4, 'catalogo-customer-success': 4, 'catalogo-suporte': 4, 'catalogo-gestor': 2,
    });
  });

  it('só muda cards_base desses 4: o resto de cada linha e os outros 6 perfis ficam como estavam', async () => {
    const ids = EM_RASCUNHO.map((chave) => seed.idFixo(`perfil:${chave}`));
    const semCards = (linhas: Record<string, unknown>[]) => linhas.map((l) => (ids.includes(l.id as string) ? { ...l, cards_base: null } : l));
    expect(semCards(await catalogo(servidor))).toEqual(semCards(antes));
  });

  it('modelo em que a Upp já pôs card não é tocado; os outros 3 recebem os seus', async () => {
    expect((await cardsDe(preenchido, 'catalogo-suporte')).cards_base).toEqual(CARD_DA_UPP);
    for (const chave of EM_RASCUNHO.filter((x) => x !== 'catalogo-suporte')) {
      expect((await cardsDe(preenchido, chave)).cards_base, chave).toEqual((await cardsDe(servidor, chave)).cards_base);
    }
  });

  it('aplicada de novo, não muda nada', async () => {
    const depois = await catalogo(servidor);
    await servidor.query(sql(M0003));
    expect(await catalogo(servidor)).toEqual(depois);
  });
});
