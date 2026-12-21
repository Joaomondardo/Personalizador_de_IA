// Migração 0009 (QA de 21/12/2026, achado 2): o Financeiro do catálogo fica com um objetivo só, como na esteira (seção 3.4). O servidor tem
// o perfil com os dois objetivos da 0008 (`segunda-via` e `comprovantes`, com as mesmas perguntas). A 0009 deixa só o `segunda-via`, leva
// para ele os agentes que tinham escolhido `comprovantes` (sem tocar as respostas) e não mexe em versão publicada.
// Bancos DESCARTÁVEIS, migrações aplicadas na ordem.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FabricaDeBancos, conectar } from '../../modulos/acesso/tests/banco-descartavel';

interface Objetivo {
  id: string;
  titulo: string;
  descricao: string;
  perguntas: Array<Record<string, unknown>>;
  exemplos: string[];
}
interface Perfil {
  chave: string;
  objetivos?: Objetivo[];
  padroes: Record<string, any>;
}
interface Seed {
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<unknown>;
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
const M0009 = '0009_financeiro_com_um_objetivo';

// Textos que a 0008 gravou no servidor.
const TITULO_0008 = 'Enviar segunda via e tirar dúvidas de cobrança';
const DESCRICAO_0008 = 'Ajuda o contato a encontrar boletos, notas e títulos em aberto.';

const TENANT = '00000000-0000-4000-8000-0000000009a1';
const PESSOA = '00000000-0000-4000-8000-0000000009c1';
const AG_COMPROVANTES = '00000000-0000-4000-8000-000000000901';
const AG_SEGUNDA_VIA = '00000000-0000-4000-8000-000000000902';
const AG_SEM_OBJETIVO = '00000000-0000-4000-8000-000000000903';
const AG_SDR = '00000000-0000-4000-8000-000000000904';
const VERSAO = '00000000-0000-4000-8000-000000000920';
const RESPOSTAS = { 'pedidos-atendidos': ['Recebimento de comprovante', 'Nota fiscal'], 'juros-parcelamento': false, 'prazo-retorno': 'até 1 dia útil' };

const fabrica = new FabricaDeBancos();
const abertos: pg.Client[] = [];
let seed: Seed;
let doSeed: Objetivo;

const idDe = (chave: string) => seed.idFixo(`perfil:${chave}`);
const FINANCEIRO = () => idDe('catalogo-financeiro');
const perfilDe = async (c: pg.Client, chave: string): Promise<Linha> =>
  (await c.query(`SELECT * FROM agent_profiles WHERE id = $1`, [idDe(chave)])).rows[0];
const semData = ({ atualizado_em: _a, ...resto }: Linha) => resto;
const agenteDe = async (c: pg.Client, id: string): Promise<Linha> =>
  (await c.query(`SELECT rascunho, rascunho_hash, nome, status::text AS status FROM agents WHERE id = $1`, [id])).rows[0];

/** Banco como o do servidor depois da 0008: o Financeiro com os dois objetivos, de perguntas iguais. `mudar` simula edição da Upp. */
async function comoNoServidor(mudar: (objetivos: Objetivo[]) => Objetivo[] = (o) => o, padraoObjetivo: string | null = null): Promise<pg.Client> {
  const c = await conectar((await fabrica.vazio()).urlDono);
  abertos.push(c);
  for (const m of ANTERIORES) await c.query(sql(m));
  const antigos = seed.perfisDeProducao().map((p) => {
    if (p.chave !== 'catalogo-financeiro') return p;
    const objetivos = mudar([
      { ...doSeed, id: 'segunda-via', titulo: TITULO_0008, descricao: DESCRICAO_0008 },
      { ...doSeed, id: 'comprovantes', titulo: 'Receber comprovantes e registrar solicitações', descricao: 'Recebe comprovantes e passa para a equipe o que precisa de conferência.' },
    ]);
    return { ...p, objetivos, padroes: { ...p.padroes, objetivo: { id: padraoObjetivo, respostas: {} } } };
  });
  await seed.inserirPerfis(c, antigos, { todasEmpresas: true });
  await c.query(`INSERT INTO tenants (id, nome, company, atualizado_em) VALUES ($1, 'Conta', 'conta-0009', now())`, [TENANT]);
  const criar = (id: string, perfil: string, nome: string, objetivo: unknown) =>
    c.query(
      `INSERT INTO agents (id, tenant_id, profile_id, nome, rascunho, rascunho_hash, criado_por_id, atualizado_em)
       VALUES ($1, $2, $3, $4, $5::jsonb, 'hash-antigo', $6, now())`,
      [id, TENANT, perfil, nome, JSON.stringify({ identidade: { nome }, objetivo }), PESSOA],
    );
  await criar(AG_COMPROVANTES, FINANCEIRO(), 'Financeiro comprovantes', { id: 'comprovantes', respostas: RESPOSTAS });
  await criar(AG_SEGUNDA_VIA, FINANCEIRO(), 'Financeiro segunda via', { id: 'segunda-via', respostas: RESPOSTAS });
  await criar(AG_SEM_OBJETIVO, FINANCEIRO(), 'Financeiro sem objetivo', { id: null, respostas: {} });
  // Outro perfil com um objetivo de mesmo id não pode ser tocado.
  await criar(AG_SDR, idDe('catalogo-sdr'), 'SDR', { id: 'comprovantes', respostas: { a: 1 } });
  await c.query(
    `INSERT INTO agent_versions (id, agent_id, tenant_id, numero, config, prompt_compilado, execucao, hash, nota, autor_id, autor_nome)
     VALUES ($1, $2, $3, 1, $4::jsonb, 'prompt com o objetivo comprovantes', '{}', 'hash-v1', 'v1', $5, 'Autor')`,
    [VERSAO, AG_COMPROVANTES, TENANT, JSON.stringify({ identidade: { nome: 'x' }, objetivo: { id: 'comprovantes', respostas: RESPOSTAS } }), PESSOA],
  );
  return c;
}

beforeAll(async () => {
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  seed = { aplicarCatalogoBase: base.aplicarCatalogoBase, inserirPerfis: base.inserirPerfis, perfisDeProducao: dados.perfisDeProducao, idFixo: dados.idFixo };
  const financeiro = seed.perfisDeProducao().find((p) => p.chave === 'catalogo-financeiro')!;
  expect(financeiro.objetivos).toHaveLength(1);
  doSeed = financeiro.objetivos![0]!;
  await fabrica.iniciar();
}, 240_000);
afterAll(async () => {
  while (abertos.length) await abertos.pop()!.end().catch(() => undefined);
  await fabrica.encerrar();
});

describe('0009 sobre o banco do servidor (Financeiro com os dois objetivos da 0008)', () => {
  let c: pg.Client;
  let outrosAntes: Linha[];
  let versaoAntes: Linha;
  const outros = async () => (await c.query(`SELECT * FROM agent_profiles WHERE id <> $1 ORDER BY id`, [FINANCEIRO()])).rows;
  const versao = async () => (await c.query(`SELECT config, prompt_compilado, hash FROM agent_versions WHERE id = $1`, [VERSAO])).rows[0];

  beforeAll(async () => {
    c = await comoNoServidor((o) => o, 'comprovantes');
    outrosAntes = await outros();
    versaoAntes = await versao();
    expect((await perfilDe(c, 'catalogo-financeiro')).objetivos.map((o: Objetivo) => o.id)).toEqual(['segunda-via', 'comprovantes']);
    await c.query(sql(M0009));
  }, 240_000);

  it('o perfil fica com um objetivo só, igual ao do seed', async () => {
    const p = await perfilDe(c, 'catalogo-financeiro');
    expect(p.objetivos).toEqual([doSeed]);
    expect(doSeed.id).toBe('segunda-via');
  });

  it('o padrão do perfil que apontava para "comprovantes" passa para o objetivo que ficou; o resto do perfil não muda', async () => {
    const p = await perfilDe(c, 'catalogo-financeiro');
    expect(p.padroes.objetivo).toEqual({ id: 'segunda-via', respostas: {} });
    const doBootstrap = seed.perfisDeProducao().find((x) => x.chave === 'catalogo-financeiro')!;
    expect({ ...p.padroes, objetivo: null }).toEqual({ ...doBootstrap.padroes, objetivo: null });
    expect(p.situacao_catalogo).toBe('PUBLICADO');
    expect(p.todas_empresas).toBe(true);
  });

  it('agente que tinha escolhido "comprovantes" passa para o objetivo que ficou, com todas as respostas', async () => {
    const a = await agenteDe(c, AG_COMPROVANTES);
    expect(a.rascunho).toEqual({ identidade: { nome: 'Financeiro comprovantes' }, objetivo: { id: 'segunda-via', respostas: RESPOSTAS } });
    // O hash não é recalculado (como na 0005 e na 0007): a primeira edição grava o certo.
    expect(a.rascunho_hash).toBe('hash-antigo');
  });

  it('agente com "segunda-via" e agente sem objetivo ficam como estavam', async () => {
    expect((await agenteDe(c, AG_SEGUNDA_VIA)).rascunho.objetivo).toEqual({ id: 'segunda-via', respostas: RESPOSTAS });
    expect((await agenteDe(c, AG_SEM_OBJETIVO)).rascunho.objetivo).toEqual({ id: null, respostas: {} });
  });

  it('não toca agente de outro perfil, os outros perfis nem a versão publicada', async () => {
    expect((await agenteDe(c, AG_SDR)).rascunho.objetivo).toEqual({ id: 'comprovantes', respostas: { a: 1 } });
    expect(await outros()).toEqual(outrosAntes);
    expect(await versao()).toEqual(versaoAntes);
    expect((await c.query(`SELECT count(*)::int AS n FROM draft_revisions`)).rows[0].n).toBe(0);
  });

  it('aplicada de novo, não muda nada', async () => {
    const perfil = await perfilDe(c, 'catalogo-financeiro');
    const agentes = (await c.query(`SELECT id, rascunho, rascunho_hash FROM agents ORDER BY id`)).rows;
    await c.query(sql(M0009));
    expect(await perfilDe(c, 'catalogo-financeiro')).toEqual(perfil);
    expect((await c.query(`SELECT id, rascunho, rascunho_hash FROM agents ORDER BY id`)).rows).toEqual(agentes);
  });
});

describe('0009 em perfil que a Upp já editou', () => {
  it('título, descrição e perguntas editados no objetivo que fica são mantidos', async () => {
    const editada = { id: 'pedidos-atendidos', texto: 'Texto da Upp?', tipo: 'texto' };
    const c = await comoNoServidor((o) => [{ ...o[0]!, titulo: 'Título da Upp', perguntas: [editada] }, o[1]!]);
    await c.query(sql(M0009));
    const p = await perfilDe(c, 'catalogo-financeiro');
    expect(p.objetivos).toEqual([{ ...doSeed, titulo: 'Título da Upp', perguntas: [editada] }]);
    expect(p.padroes.objetivo).toEqual({ id: null, respostas: {} });
    expect((await agenteDe(c, AG_COMPROVANTES)).rascunho.objetivo.id).toBe('segunda-via');
  });

  it('se a Upp mudou a lista de objetivos, nada é tocado: nem o perfil, nem os agentes', async () => {
    const c = await comoNoServidor((o) => [...o, { ...o[0]!, id: 'outro', titulo: 'Outro objetivo' }]);
    const antes = semData(await perfilDe(c, 'catalogo-financeiro'));
    await c.query(sql(M0009));
    expect(semData(await perfilDe(c, 'catalogo-financeiro'))).toEqual(antes);
    expect((await agenteDe(c, AG_COMPROVANTES)).rascunho.objetivo.id).toBe('comprovantes');
  });
});

describe('0009 em instalação nova', () => {
  it('o bootstrap grava o Financeiro com um objetivo só e a migração não tem o que mudar', async () => {
    const c = await conectar((await fabrica.vazio()).urlDono);
    abertos.push(c);
    for (const m of [...ANTERIORES, M0009]) await c.query(sql(m));
    await seed.aplicarCatalogoBase(c, { apenasImplementadas: true });
    const antes = await perfilDe(c, 'catalogo-financeiro');
    expect(antes.objetivos).toEqual([doSeed]);
    await c.query(sql(M0009));
    expect(await perfilDe(c, 'catalogo-financeiro')).toEqual(antes);
  });
});
