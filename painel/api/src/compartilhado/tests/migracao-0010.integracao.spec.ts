// Migração 0010 (respostas pelo id da opção, Frente T, 21/12/2026): opções do catálogo ganham id, "Outro" é ligado nas 4 perguntas da esteira,
// a página de status do Suporte vira tipo link e as respostas guardadas pelo texto passam a guardar o id. Banco montado pelo caminho do
// servidor (migrações na ordem, catálogo como a 0008 gravou). Bancos DESCARTÁVEIS.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { cardsComoNa0010, objetivosComoNa0008, objetivosComoNa0010, obrigatoriosComoNa0010 } from './catalogo-como-na-0008';

interface Pergunta {
  id: string;
  texto: string;
  tipo: string;
  opcoes?: unknown[];
  permiteOutro?: boolean;
}
interface Objetivo {
  id: string;
  perguntas?: Pergunta[];
}
interface Perfil {
  chave: string;
  objetivos?: Objetivo[];
  cardsBase?: unknown[];
  obrigatorios?: string[];
  [k: string]: unknown;
}
interface Seed {
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  perfisDeProducao(): Perfil[];
  idFixo(nome: string): string;
}
type Linha = Record<string, any>;

const pastaMigracoes = join(__dirname, '..', '..', '..', 'prisma', 'migrations');
const lib = join(__dirname, '..', '..', '..', 'scripts', 'lib');
const sql = (nome: string) => readFileSync(join(pastaMigracoes, nome, 'migration.sql'), 'utf8');
const ANTERIORES = [
  '0001_inicial',
  '0002_catalogo_e_cards_da_base',
  '0003_cards_dos_modelos_em_rascunho',
  '0004_horario_e_canais_da_empresa',
  '0005_perguntas_por_agente',
  '0006_faixas_do_provedor',
  '0007_perguntas_do_catalogo_no_servidor',
  '0008_catalogo_da_esteira_por_agente',
];
// A 0009 (Financeiro com um objetivo só, Frente D) roda no servidor antes desta.
const M_FINANCEIRO = '0009_financeiro_com_um_objetivo';
const M0010 = '0010_respostas_pelo_id_da_opcao';

const TENANT = '00000000-0000-4000-8000-0000000009a1';
const PESSOA = '00000000-0000-4000-8000-0000000009c1';
const SDR = '00000000-0000-4000-8000-000000000901';
const VENDEDOR = '00000000-0000-4000-8000-000000000902';
const SUPORTE = '00000000-0000-4000-8000-000000000903';
const VERSAO = '00000000-0000-4000-8000-000000000920';
const SNAPSHOT = '00000000-0000-4000-8000-000000000930';
const REVISAO = '00000000-0000-4000-8000-000000000940';

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let servidor: pg.Client;
let antes: Linha[];
let depois: Linha[];
let imutaveisAntes: Linha[];
let agentesAntes: Linha[];

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const linhaDe = (linhas: Linha[], chave: string): Linha => linhas.find((l) => l.id === idDe(chave))!;
const perguntaDe = (linha: Linha, objetivo: string, pergunta: string): Pergunta =>
  (linha.objetivos as Objetivo[]).find((o) => o.id === objetivo)!.perguntas!.find((p) => p.id === pergunta)!;

async function catalogo(c: pg.Client): Promise<Linha[]> {
  return (await c.query(`SELECT id, nome, descricao, padroes, habilidades, situacao_catalogo::text AS situacao, objetivos, obrigatorios, cards_base FROM agent_profiles ORDER BY id`)).rows;
}
async function imutaveis(c: pg.Client): Promise<Linha[]> {
  const v = (await c.query(`SELECT id, config, prompt_compilado, hash FROM agent_versions ORDER BY id`)).rows;
  const s = (await c.query(`SELECT id, config, prompt_compilado, hash FROM test_snapshots ORDER BY id`)).rows;
  const r = (await c.query(`SELECT id, config FROM draft_revisions ORDER BY id`)).rows;
  return [...v, ...s, ...r];
}
async function agentes(c: pg.Client): Promise<Linha[]> {
  return (await c.query(`SELECT id, rascunho, rascunho_hash, atualizado_em FROM agents ORDER BY id`)).rows;
}

async function agente(c: pg.Client, id: string, chave: string, rascunho: unknown) {
  await c.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'hash-' || $4, $6, '2026-12-20T10:00:00Z')`,
    [id, TENANT, idDe(chave), `agente-${chave}`, JSON.stringify(rascunho), PESSOA],
  );
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();

  // --- servidor: migrações até a 0008, com o catálogo no formato de antes (a 0008 sobrescreve os 9 modelos com o que ela traz) ---
  servidor = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(servidor);
  for (const m of ANTERIORES.slice(0, -1)) await servidor.query(sql(m));
  const antigos = seed.perfisDeProducao().map((p) => ({ ...p, objetivos: objetivosComoNa0008(p.objetivos) }));
  await seed.inserirPerfis(servidor, antigos, { todasEmpresas: false });
  await servidor.query(sql(ANTERIORES[ANTERIORES.length - 1]));
  await servidor.query(sql(M_FINANCEIRO));

  // A Upp editou a pergunta do Vendedor depois da 0008 (trocou o texto de uma opção): o "Outro" não é ligado nela.
  const vendedor = (await servidor.query(`SELECT objetivos FROM agent_profiles WHERE id = $1`, [idDe('catalogo-vendedor')])).rows[0].objetivos as Objetivo[];
  const antesDeOferecer = vendedor.find((o) => o.id === 'vender')!.perguntas!.find((p) => p.id === 'antes-de-oferecer')!;
  antesDeOferecer.opcoes = ['Para quem é a compra', ...antesDeOferecer.opcoes!.slice(1)];
  await servidor.query(`UPDATE agent_profiles SET objetivos = $2::jsonb WHERE id = $1`, [idDe('catalogo-vendedor'), JSON.stringify(vendedor)]);
  // Padrão do SDR com respostas pelo texto.
  await servidor.query(
    `UPDATE agent_profiles SET padroes = jsonb_set(padroes, '{objetivo}', $2::jsonb) WHERE id = $1`,
    [idDe('catalogo-sdr'), JSON.stringify({ id: 'qualificar', respostas: { 'o-que-descobre': ['Produto de interesse'] } })],
  );

  await servidor.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0009', now())`, [TENANT]);
  const rascunhoSdr = {
    identidade: { nome: 'Ana' },
    objetivo: {
      id: 'qualificar',
      respostas: { 'o-que-descobre': ['Cidade ou região', 'Texto que não é opção', 'Pessoa ou empresa'], 'passa-preco': true, 'pergunta-que-saiu': 'x' },
    },
  };
  await agente(servidor, SDR, 'catalogo-sdr', rascunhoSdr);
  await agente(servidor, VENDEDOR, 'catalogo-vendedor', {
    identidade: { nome: 'Bia' },
    objetivo: { id: 'vender', respostas: { 'como-compra': 'Com alguém da equipe', 'antes-de-oferecer': ['Para quem é', 'Quantidade'] } },
  });
  await agente(servidor, SUPORTE, 'catalogo-suporte', {
    identidade: { nome: 'Caio' },
    objetivo: { id: 'resolver', respostas: { 'pagina-status': 'olhar no site', 'o-que-pergunta': 'Desde quando acontece' } },
  });
  await servidor.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, SDR, TENANT, JSON.stringify(rascunhoSdr), PESSOA],
  );
  await servidor.query(
    `INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES ($1, $2, $3, 'hash-t', $4::jsonb, 'prompt', '{}')`,
    [SNAPSHOT, SDR, TENANT, JSON.stringify(rascunhoSdr)],
  );
  await servidor.query(
    `INSERT INTO draft_revisions (id, agent_id, tenant_id, config, motivo, autor_id, autor_nome) VALUES ($1, $2, $3, $4::jsonb, 'edicao', $5, 'Autor')`,
    [REVISAO, SDR, TENANT, JSON.stringify(rascunhoSdr), PESSOA],
  );

  antes = await catalogo(servidor);
  imutaveisAntes = await imutaveis(servidor);
  agentesAntes = await agentes(servidor);
  await servidor.query(sql(M0010));
  depois = await catalogo(servidor);
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0010 sobre o banco do servidor', () => {
  it('antes: o catálogo do servidor tem as opções como textos, sem "Outro" e sem link', () => {
    const sdr = perguntaDe(linhaDe(antes, 'catalogo-sdr'), 'qualificar', 'o-que-descobre');
    expect(sdr.opcoes![0]).toBe('Cidade ou região');
    expect(sdr.permiteOutro).toBeUndefined();
    expect(perguntaDe(linhaDe(antes, 'catalogo-suporte'), 'resolver', 'pagina-status').tipo).toBe('texto');
  });

  it('os modelos que a Upp não editou ficam com os objetivos do seed (opções com id, "Outro" e link)', () => {
    for (const p of seed.perfisDeProducao().filter((x) => x.chave.startsWith('catalogo-') && x.chave !== 'catalogo-vendedor')) {
      // O seed de hoje também tem o "obrigatório se" (0011): a 0010 não o conhece.
      expect(linhaDe(depois, p.chave).objetivos, p.chave).toEqual(objetivosComoNa0010(p.objetivos));
      expect(linhaDe(depois, p.chave).cards_base, p.chave).toEqual(cardsComoNa0010(p.cardsBase));
      expect(linhaDe(depois, p.chave).obrigatorios, p.chave).toEqual(obrigatoriosComoNa0010(p.chave, p.obrigatorios!));
    }
  });

  it('"Outro" fica ligado nas 4 perguntas da esteira (nos dois objetivos do SDR e no do Financeiro) e a página de status vira link', () => {
    for (const [chave, objetivo, pergunta] of [
      ['catalogo-sdr', 'qualificar', 'o-que-descobre'],
      ['catalogo-sdr', 'registrar-crm', 'o-que-descobre'],
      ['catalogo-financeiro', 'segunda-via', 'pede-antes'],
      ['catalogo-suporte', 'resolver', 'o-que-pergunta'],
    ]) {
      expect(perguntaDe(linhaDe(depois, chave), objetivo, pergunta).permiteOutro, `${chave} ${pergunta}`).toBe(true);
    }
    expect(perguntaDe(linhaDe(depois, 'catalogo-suporte'), 'resolver', 'pagina-status').tipo).toBe('link');
  });

  it('pergunta que a Upp editou não ganha "Outro", mas as opções ganham id com o texto que ela gravou', () => {
    const p = perguntaDe(linhaDe(depois, 'catalogo-vendedor'), 'vender', 'antes-de-oferecer');
    expect(p.permiteOutro).toBeUndefined();
    expect(p.opcoes!.slice(0, 2)).toEqual([{ id: 'op-1', texto: 'Para quem é a compra' }, { id: 'op-2', texto: 'O que precisa resolver' }]);
    expect(perguntaDe(linhaDe(depois, 'catalogo-vendedor'), 'vender', 'como-compra').opcoes![1]).toEqual({ id: 'op-2', texto: 'Com alguém da equipe' });
  });

  it('o resto do perfil não muda (nome, descrição, cards, obrigatórios, situação, ações)', () => {
    const fixo = (l: Linha) => ({ nome: l.nome, descricao: l.descricao, h: l.habilidades, s: l.situacao, o: l.obrigatorios, c: l.cards_base, ia: l.padroes.ia });
    expect(depois.map(fixo)).toEqual(antes.map(fixo));
  });

  it('respostas pelo texto passam a guardar o id; o que não bate fica como está', async () => {
    const [sdr, vendedor, suporte] = await agentes(servidor);
    expect(sdr.rascunho.objetivo.respostas).toEqual({
      'o-que-descobre': ['op-1', 'Texto que não é opção', 'op-5'],
      'passa-preco': true,
      'pergunta-que-saiu': 'x',
    });
    // "Para quem é" não existe mais no catálogo do Vendedor (a Upp trocou o texto): fica como está.
    expect(vendedor.rascunho.objetivo.respostas).toEqual({ 'como-compra': 'op-2', 'antes-de-oferecer': ['Para quem é', 'op-3'] });
    // Resposta antiga da página de status que não é link não é apagada.
    expect(suporte.rascunho.objetivo.respostas).toEqual({ 'pagina-status': 'olhar no site', 'o-que-pergunta': 'op-3' });
    expect(sdr.rascunho.identidade).toEqual({ nome: 'Ana' });
  });

  it('o padrão do perfil também passa a guardar o id', () => {
    expect(linhaDe(depois, 'catalogo-sdr').padroes.objetivo).toEqual({ id: 'qualificar', respostas: { 'o-que-descobre': ['op-2'] } });
  });

  it('não toca rascunho_hash nem atualizado_em dos agentes; versões, snapshots e revisões ficam intactas', async () => {
    const agora = await agentes(servidor);
    expect(agora.map((a) => [a.rascunho_hash, a.atualizado_em])).toEqual(agentesAntes.map((a) => [a.rascunho_hash, a.atualizado_em]));
    expect(await imutaveis(servidor)).toEqual(imutaveisAntes);
    expect(imutaveisAntes).toHaveLength(3);
  });

  it('aplicada de novo, não muda nada', async () => {
    const catalogoAgora = await catalogo(servidor);
    const agentesAgora = await agentes(servidor);
    await servidor.query(sql(M0010));
    expect(await catalogo(servidor)).toEqual(catalogoAgora);
    expect(await agentes(servidor)).toEqual(agentesAgora);
  });
});
