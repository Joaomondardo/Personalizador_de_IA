// Migração 0024 (E4.8 e E4.9, 22/12/2026): coluna `quando_usar` em `agent_profiles`, os 21 textos aprovados, as ações do Customer Success e a
// IA padrão do Gestor de Relatórios. O banco tem todas as migrações anteriores e o catálogo como o servidor o tem. Bancos DESCARTÁVEIS.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { textosAprovados } from './textos-quando-usar';

type Linha = Record<string, any>;
interface Perfil {
  chave: string;
  padroes: Record<string, any>;
  habilidades: Record<string, string>;
  quandoUsar?: Record<string, string>;
}
interface Seed {
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<Record<string, number>>;
  perfisDeProducao(): Perfil[];
  idFixo(nome: string): string;
}

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const M0024 = '0024_quando_usar_das_habilidades';
const ANTERIORES = readdirSync(pastaMigracoes, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name < M0024).map((d) => d.name).sort();
const TEXTOS = textosAprovados();
const CS = 'catalogo-customer-success';
const RELATORIOS = 'catalogo-gestor-relatorios';
const PROVEDOR = '11111111-1111-4111-8111-111111111111';
const IA_SUPORTE = { provedorId: PROVEDOR, modelo: 'gpt-5-mini', esforco: 'medium', temperatura: null, tetoTokens: { ativo: true, valor: 20000 } };

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const perfis = async (c: pg.Client): Promise<Linha[]> => (await c.query(`SELECT * FROM agent_profiles ORDER BY id`)).rows;
const perfilDe = async (c: pg.Client, chave: string) => (await perfis(c)).find((l) => l.id === idDe(chave))!;
const definirIa = (c: pg.Client, chave: string, ia: unknown) =>
  c.query(`UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{ia}', $2::jsonb) WHERE id = $1`, [idDe(chave), JSON.stringify(ia)]);

/** O Customer Success de antes: "Anotar" ligada por padrão e sem "Criar card". */
function comoAntes(p: Perfil): Perfil {
  if (p.chave !== CS) return p;
  const { criar_card_crm: _nova, ...habilidades } = p.habilidades;
  return { ...p, habilidades, padroes: { ...p.padroes, habilidades: { ativas: ['consultar_base', 'transferir_para_equipe', 'anotar_card', 'concluir_atendimento'] } } };
}

async function servidorNaAnterior(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES) await c.query(sql(m));
  await c.query(`INSERT INTO providers (id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, 'OpenAI', 'openai', true, '[]'::jsonb, now())`, [PROVEDOR]);
  await seed.inserirPerfis(c, seed.perfisDeProducao().map(comoAntes), { todasEmpresas: false });
  await definirIa(c, 'catalogo-suporte', IA_SUPORTE);
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { inserirPerfis: base.inserirPerfis, aplicarCatalogoBase: base.aplicarCatalogoBase, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('os textos aprovados', () => {
  it('a especificação tem os 21, e o seed traz os mesmos', () => {
    expect(Object.values(TEXTOS).flatMap((t) => Object.keys(t))).toHaveLength(21);
    for (const p of seed.perfisDeProducao()) expect(p.quandoUsar ?? {}, p.chave).toEqual(TEXTOS[p.chave] ?? {});
  });
});

describe('0024 sobre o catálogo do servidor', () => {
  it('grava os textos, arruma o Customer Success e a IA do Gestor de Relatórios, não mexe no resto, e rodar de novo não muda nada', async () => {
    const c = await servidorNaAnterior();
    const antes = await perfis(c);
    await c.query(sql(M0024));
    const depois = await perfis(c);
    for (const a of antes) {
      const chave = seed.perfisDeProducao().find((p) => idDe(p.chave) === a.id)!.chave;
      const esperado: Linha = { ...a, quando_usar: TEXTOS[chave] ?? {} };
      if (chave === CS) {
        esperado.habilidades = { ...a.habilidades, criar_card_crm: 'edicao' };
        esperado.padroes = { ...a.padroes, habilidades: { ativas: ['consultar_base', 'transferir_para_equipe', 'concluir_atendimento'] } };
      }
      if (chave === RELATORIOS) esperado.padroes = { ...a.padroes, ia: IA_SUPORTE };
      const d = depois.find((l) => l.id === a.id)!;
      expect({ ...d, atualizado_em: null }, chave).toEqual({ ...esperado, atualizado_em: null });
    }
    await c.query(sql(M0024));
    expect(await perfis(c)).toEqual(depois);
  }, 120_000);

  it('texto que a Upp já escreveu (ou apagou) fica; só entram os que faltam', async () => {
    const c = await servidorNaAnterior();
    await c.query(sql(M0024));
    const meus = { transferir_para_equipe: 'Texto da Upp.', criar_card_crm: '' };
    await c.query(`UPDATE agent_profiles SET quando_usar = $2::jsonb WHERE id = $1`, [idDe('catalogo-sdr'), JSON.stringify(meus)]);
    await c.query(sql(M0024));
    expect((await perfilDe(c, 'catalogo-sdr')).quando_usar).toEqual({ ...TEXTOS['catalogo-sdr'], ...meus });
  }, 120_000);

  it('Customer Success já arrumado pela Upp fica como está', async () => {
    const c = await servidorNaAnterior();
    const ativas = ['consultar_base', 'criar_card_crm', 'anotar_card'];
    await c.query(
      `UPDATE agent_profiles SET habilidades = habilidades || '{"criar_card_crm":"leitura"}'::jsonb, padroes = jsonb_set(padroes, '{habilidades,ativas}', $2::jsonb) WHERE id = $1`,
      [idDe(CS), JSON.stringify(ativas)],
    );
    await c.query(sql(M0024));
    const cs = await perfilDe(c, CS);
    expect(cs.habilidades.criar_card_crm).toBe('leitura');
    expect(cs.padroes.habilidades.ativas).toEqual(ativas);
  }, 120_000);

  it.each([
    ['sem provedor', null, true],
    ['provedor vazio', '', true],
    ['provedor que não existe mais', '22222222-2222-4222-8222-222222222222', true],
    ['texto que não é id', 'nao-e-uuid', true],
    ['provedor que existe', PROVEDOR, false],
  ])('IA padrão do Gestor de Relatórios, %s: copia do Suporte = %s', async (_nome, provedorId, copia) => {
    const c = await servidorNaAnterior();
    const minha = { provedorId, modelo: 'modelo-da-upp', esforco: 'high' };
    await definirIa(c, RELATORIOS, minha);
    await c.query(sql(M0024));
    expect((await perfilDe(c, RELATORIOS)).padroes.ia).toEqual(copia ? IA_SUPORTE : minha);
  }, 120_000);

  it('sem provedor válido no Suporte, o Gestor de Relatórios fica como está', async () => {
    const c = await servidorNaAnterior();
    await definirIa(c, 'catalogo-suporte', { ...IA_SUPORTE, provedorId: null });
    const antes = (await perfilDe(c, RELATORIOS)).padroes.ia;
    await c.query(sql(M0024));
    expect((await perfilDe(c, RELATORIOS)).padroes.ia).toEqual(antes);
  }, 120_000);

  it('o bootstrap de produção garante a mesma IA quando o modelo nasce depois da migração', async () => {
    const c = await servidorNaAnterior();
    await c.query(sql(M0024));
    await c.query(`DELETE FROM agent_profiles WHERE id = $1`, [idDe(RELATORIOS)]);
    expect((await seed.aplicarCatalogoBase(c, { apenasImplementadas: true })).agent_profiles).toBe(1);
    const nascido = await perfilDe(c, RELATORIOS);
    expect(nascido.padroes.ia).toEqual(IA_SUPORTE);
    await seed.aplicarCatalogoBase(c, { apenasImplementadas: true });
    expect(await perfilDe(c, RELATORIOS)).toEqual(nascido);
  }, 120_000);

  it('agente já criado, versões e rascunhos não são tocados', () => {
    const comandos = sql(M0024).replace(/--.*$/gm, '');
    expect(new Set([...comandos.matchAll(/\b(?:UPDATE|INSERT INTO|DELETE FROM|ALTER TABLE)\s+(?:public\.)?(\w+)/g)].map((m) => m[1]))).toEqual(new Set(['agent_profiles']));
  });
});
