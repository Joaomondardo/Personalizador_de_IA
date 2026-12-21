import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

interface Rotinas {
  inserirPerfis(c: pg.Client, lista: unknown[], o: { todasEmpresas: boolean }): Promise<number>;
  perfis(o: { provedorId: string | null; modelo: string; esforco: string | null }): Array<{ chave: string }>;
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<{ skills: number; settings: number; agent_profiles: number }>;
  catalogoHabilidades(o?: { apenasImplementadas?: boolean }): Array<{ chave: string; ordem: number; implementada: boolean }>;
  SETTINGS_PADRAO: Array<{ chave: string; valor: unknown }>;
}

async function carregar(): Promise<Rotinas> {
  const lib = join(__dirname, '..', '..', '..', '..', 'scripts', 'lib');
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  return { aplicarCatalogoBase: base.aplicarCatalogoBase, inserirPerfis: base.inserirPerfis, perfis: dados.perfis, catalogoHabilidades: dados.catalogoHabilidades, SETTINGS_PADRAO: dados.SETTINGS_PADRAO };
}

// Bootstrap de produção (habilidades implementadas + settings). Roda como dono numa conexão própria, sobre
// CÓPIAS TEMPORÁRIAS de `skills`, `settings` e `agent_profiles` (pg_temp vem primeiro no search_path): o banco de desenvolvimento
// não é lido nem alterado, e as cópias somem ao fechar a conexão.
let dono: pg.Client;
let r: Rotinas;
/** idFixo('perfil:atendimento-geral') e idFixo('perfil:pre-vendas'). */
const DEMO = { atendimentoGeral: '79f36b2a-1698-5617-b2fb-e5468b4933da', preVendas: '71ed4449-8d1a-5950-bdb9-d2cd60758ff6' };

beforeAll(async () => {
  r = await carregar();
  dono = new pg.Client({ connectionString: process.env.DATABASE_URL_DONO });
  await dono.connect();
});

afterAll(async () => {
  await dono?.end();
});

beforeEach(async () => {
  await dono.query('DROP TABLE IF EXISTS pg_temp.skills');
  await dono.query('DROP TABLE IF EXISTS pg_temp.settings');
  await dono.query('DROP TABLE IF EXISTS pg_temp.agent_profiles');
  await dono.query('CREATE TEMP TABLE agent_profiles (LIKE public.agent_profiles INCLUDING ALL)');
  await dono.query('CREATE TEMP TABLE skills (LIKE public.skills INCLUDING ALL)');
  await dono.query('CREATE TEMP TABLE settings (LIKE public.settings INCLUDING ALL)');
});

describe('bootstrap de produção: catálogo base', () => {
  it('cria só as habilidades implementadas e as settings padrão', async () => {
    const novas = await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    // Só os 8 modelos do catálogo (E1.2), em rascunho até a Upp publicar. Os 2 perfis de demonstração ficam fora (G17, parte b).
    expect(novas).toEqual({ skills: 11, settings: 4, agent_profiles: 8 });

    const skills = (await dono.query('SELECT chave, implementada, habilitada, ordem, tipo, fase FROM pg_temp.skills ORDER BY ordem')).rows;
    expect(skills.map((s) => s.chave)).toEqual(['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'interpretar_datas', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card']);
    expect(skills.every((s) => s.implementada && s.habilitada)).toBe(true);
    // A ordem é a do catálogo completo (a mesma do seed).
    const esperadas = r.catalogoHabilidades().filter((h) => h.implementada).map((h) => h.ordem);
    expect(skills.map((s) => s.ordem)).toEqual(esperadas);

    const settings = (await dono.query('SELECT chave, valor FROM pg_temp.settings ORDER BY chave')).rows;
    expect(settings).toEqual([
      { chave: 'motor.tempo_limite_s', valor: 60 },
      { chave: 'retencao.dias', valor: { rastro: 90, testeMensagens: 30, consumo: 365, acoes: 365, auditoria: 365 } },
      { chave: 'teste.cota_diaria_mensagens', valor: 200 },
      { chave: 'webhook.teto_por_minuto_empresa', valor: 300 },
    ]);
    expect(settings.map((s) => s.chave)).toEqual(r.SETTINGS_PADRAO.map((s) => s.chave).sort());
  });

  it('instalação nova: só os 8 modelos do catálogo, com id fixo, em rascunho, sem vínculo com empresa; sem os 2 perfis de demonstração', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    const todos = (await dono.query('SELECT id, nome, ativo, todas_empresas, padroes, habilidades, situacao_catalogo FROM pg_temp.agent_profiles ORDER BY nome')).rows;
    // G17, parte (b) (João, 20/12): "Atendimento geral" e "Pré-vendas" são só do seed de desenvolvimento.
    expect(todos.some((p) => ['Atendimento geral', 'Pré-vendas'].includes(p.nome))).toBe(false);
    expect(todos.some((p) => [DEMO.atendimentoGeral, DEMO.preVendas].includes(p.id))).toBe(false);
    expect(todos).toHaveLength(8);
    expect(todos.every((p) => p.situacao_catalogo === 'RASCUNHO' && p.ativo && p.todas_empresas === false)).toBe(true);
    for (const p of todos) expect(p.padroes.ia.tetoTokens).toEqual({ ativo: true, valor: 20000 });
    for (const p of todos) expect(p.padroes.ia.provedorId).toBeNull();
    // Só habilidades do catálogo de produção no mapa do perfil.
    for (const p of todos) expect(Object.keys(p.habilidades).every((k) => ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'interpretar_datas', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card'].includes(k))).toBe(true);
  });

  it('não sobrescreve perfil editado pela Upp nem recria um apagado em duplicidade', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    await dono.query(`UPDATE pg_temp.agent_profiles SET nome = 'Meu perfil', todas_empresas = true, situacao_catalogo = 'PUBLICADO' WHERE nome = 'SDR'`);
    expect(await r.aplicarCatalogoBase(dono, { apenasImplementadas: true })).toMatchObject({ agent_profiles: 0 });
    const { rows } = await dono.query(`SELECT nome, todas_empresas FROM pg_temp.agent_profiles WHERE situacao_catalogo = 'PUBLICADO' ORDER BY nome`);
    expect(rows).toEqual([{ nome: 'Meu perfil', todas_empresas: true }]);
    expect((await dono.query('SELECT count(*)::int AS n FROM pg_temp.agent_profiles')).rows[0].n).toBe(8);
  });

  it('servidor que já tem os 2 perfis de demonstração (bootstrap de antes de 20/12): o bootstrap não apaga nem altera os dois', async () => {
    // Como o servidor ficou: os 2 perfis gravados pelo bootstrap antigo, um deles já marcado como rascunho pela Upp (G17, parte a).
    const demonstracao = r.perfis({ provedorId: null, modelo: 'gpt-5-mini', esforco: null }).filter((p) => ['atendimento-geral', 'pre-vendas'].includes(p.chave));
    expect(await r.inserirPerfis(dono, demonstracao, { todasEmpresas: false })).toBe(2);
    await dono.query(`UPDATE pg_temp.agent_profiles SET situacao_catalogo = 'RASCUNHO' WHERE id = $1`, [DEMO.preVendas]);
    const linhas = async () => (await dono.query(`SELECT * FROM pg_temp.agent_profiles WHERE id = ANY($1::uuid[]) ORDER BY id`, [[DEMO.atendimentoGeral, DEMO.preVendas]])).rows;
    const antes = await linhas();
    expect(antes).toHaveLength(2);
    expect(await r.aplicarCatalogoBase(dono, { apenasImplementadas: true })).toMatchObject({ agent_profiles: 8 });
    expect(await r.aplicarCatalogoBase(dono, { apenasImplementadas: true })).toMatchObject({ agent_profiles: 0 });
    expect(await linhas()).toEqual(antes);
    expect((await dono.query('SELECT count(*)::int AS n FROM pg_temp.agent_profiles')).rows[0].n).toBe(10);
  });

  it('rodar duas vezes não duplica nem sobrescreve o que a Upp ajustou', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    await dono.query(`UPDATE pg_temp.skills SET habilitada = false, nome = 'Ajustada pela Upp' WHERE chave = 'consultar_base'`);
    await dono.query(`UPDATE pg_temp.settings SET valor = '90'::jsonb WHERE chave = 'motor.tempo_limite_s'`);
    await dono.query(`UPDATE pg_temp.settings SET valor = '5'::jsonb WHERE chave = 'teste.cota_diaria_mensagens'`);

    const segunda = await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    expect(segunda).toEqual({ skills: 0, settings: 0, agent_profiles: 0 });

    expect((await dono.query('SELECT count(*)::int AS n FROM pg_temp.skills')).rows[0].n).toBe(11);
    expect((await dono.query('SELECT count(*)::int AS n FROM pg_temp.settings')).rows[0].n).toBe(4);
    const base = (await dono.query(`SELECT nome, habilitada FROM pg_temp.skills WHERE chave = 'consultar_base'`)).rows[0];
    expect(base).toEqual({ nome: 'Ajustada pela Upp', habilitada: false });
    const valores = (await dono.query('SELECT chave, valor FROM pg_temp.settings ORDER BY chave')).rows;
    expect(valores).toEqual([
      { chave: 'motor.tempo_limite_s', valor: 90 },
      { chave: 'retencao.dias', valor: { rastro: 90, testeMensagens: 30, consumo: 365, acoes: 365, auditoria: 365 } },
      { chave: 'teste.cota_diaria_mensagens', valor: 5 },
      { chave: 'webhook.teto_por_minuto_empresa', valor: 300 },
    ]);
  });

  it('reaplicar completa o que faltar sem tocar no que existe', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    await dono.query(`DELETE FROM pg_temp.skills WHERE chave = 'interpretar_datas'`);
    expect(await r.aplicarCatalogoBase(dono, { apenasImplementadas: true })).toEqual({ skills: 1, settings: 0, agent_profiles: 0 });
  });

  it('o seed completo usa a mesma rotina e traz o catálogo inteiro', async () => {
    const completo = await r.aplicarCatalogoBase(dono);
    expect(completo.skills).toBe(r.catalogoHabilidades().length);
    expect(completo.skills).toBeGreaterThan(3);
  });
});
