// Migração 0011 ("obrigatório se", Frente T, PR T2, 21/12/2026): só dados. O banco é montado pelo caminho do servidor (migrações na ordem,
// catálogo como a 0008, a 0009 e a 0010 o deixaram). Bancos DESCARTÁVEIS.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';
import { cardsComoNa0010, objetivosComoNa0008, obrigatoriosComoNa0010, objetivosSemExemplos } from './catalogo-como-na-0008';

interface Perfil {
  chave: string;
  objetivos?: unknown[];
  obrigatorios?: string[];
  cardsBase?: unknown[];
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
  '0009_financeiro_com_um_objetivo',
  '0010_respostas_pelo_id_da_opcao',
];
const M0011 = '0011_obrigatorio_se_do_catalogo';

const TENANT = '00000000-0000-4000-8000-0000000010a1';
const PESSOA = '00000000-0000-4000-8000-0000000010c1';
const AGENTE = '00000000-0000-4000-8000-000000001001';
const VERSAO = '00000000-0000-4000-8000-000000001020';
const SNAPSHOT = '00000000-0000-4000-8000-000000001030';
const REVISAO = '00000000-0000-4000-8000-000000001040';

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let servidor: pg.Client;
let antes: Linha[];
let depois: Linha[];
let imutaveisAntes: Linha[];
let agenteAntes: Linha;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const linhaDe = (linhas: Linha[], chave: string): Linha => linhas.find((l) => l.id === idDe(chave))!;
const cardDe = (linha: Linha, id: string) => (linha.cards_base as Array<{ id: string }>).find((c) => c.id === id)!;
const objetivoDe = (linha: Linha, id: string) => (linha.objetivos as Array<{ id: string; exige?: unknown }>).find((o) => o.id === id)!;

async function catalogo(c: pg.Client): Promise<Linha[]> {
  return (await c.query(`SELECT id, nome, descricao, padroes, habilidades, situacao_catalogo::text AS situacao, objetivos, obrigatorios, cards_base FROM agent_profiles ORDER BY id`)).rows;
}
async function imutaveis(c: pg.Client): Promise<Linha[]> {
  const v = (await c.query(`SELECT id, config, prompt_compilado, hash FROM agent_versions ORDER BY id`)).rows;
  const s = (await c.query(`SELECT id, config, prompt_compilado, hash FROM test_snapshots ORDER BY id`)).rows;
  const r = (await c.query(`SELECT id, config FROM draft_revisions ORDER BY id`)).rows;
  return [...v, ...s, ...r];
}

/** Um servidor com as migrações até a 0010 e o catálogo no formato de antes (a 0008 sobrescreve os modelos e a 0010 converte). */
async function servidorNa0010(): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES.slice(0, 8)) await c.query(sql(m));
  const antigos = seed.perfisDeProducao().map((p) => ({ ...p, objetivos: objetivosComoNa0008(p.objetivos), cardsBase: cardsComoNa0010(p.cardsBase), obrigatorios: obrigatoriosComoNa0010(p.chave, p.obrigatorios!) }));
  await seed.inserirPerfis(c, antigos, { todasEmpresas: false });
  for (const m of ANTERIORES.slice(8)) await c.query(sql(m));
  return c;
}
/** Os perfis com todas as colunas, `atualizado_em` também. */
const perfisInteiros = async (c: pg.Client): Promise<Linha[]> => (await c.query(`SELECT * FROM agent_profiles ORDER BY id`)).rows;

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  await fabrica.iniciar();

  servidor = await servidorNa0010();

  // A Upp editou o card do Customer Success depois da 0008 (trocou o exemplo): ele não é alterado.
  const cs = (await servidor.query(`SELECT cards_base FROM agent_profiles WHERE id = $1`, [idDe('catalogo-customer-success')])).rows[0].cards_base as Array<Record<string, unknown>>;
  const implantacao = cs.find((c) => c.id === 'implantacao')!;
  implantacao.exemplo = 'Exemplo que a Upp escreveu.';
  await servidor.query(`UPDATE agent_profiles SET cards_base = $2::jsonb WHERE id = $1`, [idDe('catalogo-customer-success'), JSON.stringify(cs)]);

  await servidor.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0010', now())`, [TENANT]);
  const rascunho = { identidade: { nome: 'Ana' }, objetivo: { id: 'qualificar', respostas: { 'fora-da-area': 'op-2' } } };
  await servidor.query(
    `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
     VALUES ($1, $2, $3, 'SDR da conta', $4::jsonb, 'hash-antigo', $5, '2026-12-20T10:00:00Z')`,
    [AGENTE, TENANT, idDe('catalogo-sdr'), JSON.stringify(rascunho), PESSOA],
  );
  await servidor.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AGENTE, TENANT, JSON.stringify(rascunho), PESSOA],
  );
  await servidor.query(`INSERT INTO test_snapshots (id, agent_id, tenant_id, hash, config, prompt_compilado, execucao) VALUES ($1, $2, $3, 'hash-t', $4::jsonb, 'prompt', '{}')`, [SNAPSHOT, AGENTE, TENANT, JSON.stringify(rascunho)]);
  await servidor.query(`INSERT INTO draft_revisions (id, agent_id, tenant_id, config, motivo, autor_id, autor_nome) VALUES ($1, $2, $3, $4::jsonb, 'edicao', $5, 'Autor')`, [REVISAO, AGENTE, TENANT, JSON.stringify(rascunho), PESSOA]);

  antes = await catalogo(servidor);
  imutaveisAntes = await imutaveis(servidor);
  agenteAntes = (await servidor.query(`SELECT rascunho, rascunho_hash, atualizado_em FROM agents WHERE id = $1`, [AGENTE])).rows[0];
  await servidor.query(sql(M0011));
  depois = await catalogo(servidor);
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0011 sobre o banco do servidor', () => {
  it('antes: o catálogo do servidor não tem condição nenhuma', () => {
    expect(JSON.stringify(antes.map((l) => [l.cards_base, l.objetivos]))).not.toContain('obrigatorioSe');
    expect(JSON.stringify(antes.map((l) => l.objetivos))).not.toContain('"exige"');
    expect(linhaDe(antes, 'catalogo-gestor-relatorios').obrigatorios).toContain('conhecimento.bases');
  });

  it('Financeiro: o card de juros é obrigatório se a pergunta de juros é Sim', () => {
    expect(cardDe(linhaDe(depois, 'catalogo-financeiro'), 'cobranca-negociacao')).toMatchObject({ obrigatorio: false, obrigatorioSe: { pergunta: 'juros-parcelamento', resposta: true } });
  });

  it('Customer Success: o card editado pela Upp fica como está', () => {
    const c = cardDe(linhaDe(depois, 'catalogo-customer-success'), 'implantacao');
    expect(c).toEqual(cardDe(linhaDe(antes, 'catalogo-customer-success'), 'implantacao'));
    expect((c as Record<string, unknown>).obrigatorioSe).toBeUndefined();
  });

  it('Gestor de Relatórios: o card das equipes depende do objetivo e a base sai dos obrigatórios', () => {
    const gr = linhaDe(depois, 'catalogo-gestor-relatorios');
    expect(cardDe(gr, 'equipes-responsaveis')).toMatchObject({ obrigatorio: false, obrigatorioSe: { objetivos: ['relatorio-atendimento', 'relatorio-completo'] } });
    expect(gr.obrigatorios).toEqual(['identidade.nome', 'identidade.saudacao', 'horarios.faixas', 'objetivo.id']);
  });

  it('SDR: o site é exigido se a resposta é "Indicar o site"; no objetivo do CRM a habilidade também', () => {
    const sdr = linhaDe(depois, 'catalogo-sdr');
    expect(objetivoDe(sdr, 'qualificar').exige).toEqual([{ campo: 'empresa.site', se: { pergunta: 'fora-da-area', resposta: 'op-2' } }]);
    expect(objetivoDe(sdr, 'registrar-crm').exige).toEqual([{ campo: 'empresa.site', se: { pergunta: 'fora-da-area', resposta: 'op-2' } }, { campo: 'habilidade:criar_card_crm' }]);
  });

  it('o resto do catálogo não muda (modelos que a 0011 não cita, nome, função, ações, situação)', () => {
    const citados = ['catalogo-financeiro', 'catalogo-customer-success', 'catalogo-gestor-relatorios', 'catalogo-sdr'].map(idDe);
    for (const l of depois.filter((x) => !citados.includes(x.id))) expect(l).toEqual(antes.find((a) => a.id === l.id));
    const fixo = (l: Linha) => ({ nome: l.nome, descricao: l.descricao, h: l.habilidades, s: l.situacao, ia: l.padroes });
    expect(depois.map(fixo)).toEqual(antes.map(fixo));
  });

  it('o catálogo depois da 0011 é o do seed (nos modelos que a Upp não editou)', () => {
    for (const p of seed.perfisDeProducao().filter((x) => ['catalogo-financeiro', 'catalogo-gestor-relatorios', 'catalogo-sdr'].includes(x.chave))) {
      const l = linhaDe(depois, p.chave);
      expect(l.cards_base, p.chave).toEqual(p.cardsBase);
      // Os exemplos só chegam na 0022.
      expect(l.objetivos, p.chave).toEqual(objetivosSemExemplos(p.objetivos));
      expect(l.obrigatorios, p.chave).toEqual(p.obrigatorios);
    }
  });

  it('não toca o agente nem as versões, os testes e as revisões gravados', async () => {
    expect((await servidor.query(`SELECT rascunho, rascunho_hash, atualizado_em FROM agents WHERE id = $1`, [AGENTE])).rows[0]).toEqual(agenteAntes);
    expect(await imutaveis(servidor)).toEqual(imutaveisAntes);
    expect(imutaveisAntes).toHaveLength(3);
  });

  it('aplicada de novo, não muda nada, nem a data da última alteração do perfil', async () => {
    const agora = await perfisInteiros(servidor);
    await servidor.query(sql(M0011));
    expect(await perfisInteiros(servidor)).toEqual(agora);
  });

  // O card com um item a mais ainda "contém" o card da 0008: só a igualdade mostra que a Upp mexeu nele.
  it('a Upp acrescentou uma orientação aos cards: nada muda nesses perfis, nem os obrigatórios, nem a data', async () => {
    const c = await servidorNa0010();
    const editados = [
      ['catalogo-financeiro', 'cobranca-negociacao'],
      ['catalogo-customer-success', 'implantacao'],
      ['catalogo-gestor-relatorios', 'equipes-responsaveis'],
    ] as const;
    for (const [chave, id] of editados) {
      const cards = (await c.query(`SELECT cards_base FROM agent_profiles WHERE id = $1`, [idDe(chave)])).rows[0].cards_base as Array<{ id: string; orientacoes: string[] }>;
      cards.find((x) => x.id === id)!.orientacoes.push('Orientação que a Upp escreveu');
      await c.query(`UPDATE agent_profiles SET cards_base = $2::jsonb WHERE id = $1`, [idDe(chave), JSON.stringify(cards)]);
    }
    const deles = async () => (await perfisInteiros(c)).filter((l) => editados.some(([chave]) => idDe(chave) === l.id));
    const antesDela = await deles();
    expect(antesDela).toHaveLength(3);
    await c.query(sql(M0011));
    expect(await deles()).toEqual(antesDela);
  });
});
