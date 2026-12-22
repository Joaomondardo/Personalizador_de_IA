import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

interface Rotinas {
  aplicarCatalogoBase(c: pg.Client, o?: { apenasImplementadas?: boolean }): Promise<{ skills: number; settings: number; agent_profiles: number }>;
  catalogoHabilidades(o?: { apenasImplementadas?: boolean }): Array<{ chave: string; ordem: number; implementada: boolean }>;
  SETTINGS_PADRAO: Array<{ chave: string; valor: unknown }>;
}

async function carregar(): Promise<Rotinas> {
  const lib = join(__dirname, '..', '..', '..', '..', 'scripts', 'lib');
  const [base, dados] = await Promise.all([import(pathToFileURL(join(lib, 'catalogo-base.mjs')).href), import(pathToFileURL(join(lib, 'seed-dados.mjs')).href)]);
  return { aplicarCatalogoBase: base.aplicarCatalogoBase, catalogoHabilidades: dados.catalogoHabilidades, SETTINGS_PADRAO: dados.SETTINGS_PADRAO };
}

// Bootstrap de produção (habilidades implementadas + settings). Roda como dono numa conexão própria, sobre
// CÓPIAS TEMPORÁRIAS de `skills`, `settings` e `agent_profiles` (pg_temp vem primeiro no search_path): o banco de desenvolvimento
// não é lido nem alterado, e as cópias somem ao fechar a conexão.
let dono: pg.Client;
let r: Rotinas;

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
    // Os 2 perfis de demonstração e os 9 modelos do catálogo (E1.2 e o Gestor de Relatórios, ficha 009).
    expect(novas).toEqual({ skills: 13, settings: 4, agent_profiles: 11 });

    const skills = (await dono.query('SELECT chave, implementada, habilitada, ordem, tipo, fase FROM pg_temp.skills ORDER BY ordem')).rows;
    expect(skills.map((s) => s.chave)).toEqual(['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'interpretar_datas', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card', 'ler_atividade_agentes', 'ler_numeros_atendimento']);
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

  it('cria os dois perfis padrão com id fixo, sem vínculo com empresa, no formato atual', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    const todos = (await dono.query('SELECT id, nome, ativo, todas_empresas, padroes, habilidades, situacao_catalogo FROM pg_temp.agent_profiles ORDER BY nome')).rows;
    const rows = todos.filter((p) => ['Atendimento geral', 'Pré-vendas'].includes(p.nome));
    expect(rows.map((p) => p.nome)).toEqual(['Atendimento geral', 'Pré-vendas']);
    // Esteira por agente (Ruda, 21/12): em produção os perfis de demonstração ficam fora do catálogo do cliente (rascunho) e os modelos
    // nascem como na esteira: 8 publicados e o SDR consultivo em rascunho. QA de 21/12 (achado 1): os modelos do catálogo nascem para
    // todas as empresas (o Gestor de Relatórios nasceu sem empresa e nenhum cliente o via); os de demonstração, sem vínculo com empresa.
    expect(rows.every((p) => p.situacao_catalogo === 'RASCUNHO')).toBe(true);
    const modelos = todos.filter((p) => !rows.includes(p));
    expect(modelos).toHaveLength(9);
    expect(modelos.filter((p) => p.situacao_catalogo === 'RASCUNHO').map((p) => p.nome)).toEqual(['SDR consultivo']);
    expect(modelos.every((p) => p.ativo && p.todas_empresas === true)).toBe(true);
    // O cliente de uma empresa nova vê os 8 da esteira: publicados, ativos e para todas as empresas.
    expect(modelos.filter((p) => p.ativo && p.todas_empresas === true && p.situacao_catalogo === 'PUBLICADO')).toHaveLength(8);
    expect(modelos.find((p) => p.nome === 'Gestor de Relatórios')).toMatchObject({ todas_empresas: true, situacao_catalogo: 'PUBLICADO' });
    for (const p of todos) expect(p.padroes.ia.tetoTokens).toEqual({ ativo: true, valor: 20000 });
    expect(rows.every((p) => p.ativo && p.todas_empresas === false)).toBe(true);
    const prevendas = rows.find((p) => p.nome === 'Pré-vendas');
    expect(prevendas.id).toBe('71ed4449-8d1a-5950-bdb9-d2cd60758ff6');
    expect(prevendas.padroes.ia.provedorId).toBeNull();
    // Só habilidades do catálogo de produção no mapa do perfil.
    for (const p of todos) expect(Object.keys(p.habilidades).every((k) => ['consultar_base', 'consultar_contato', 'transferir_para_equipe', 'transferir_para_atendente', 'concluir_atendimento', 'interpretar_datas', 'atualizar_contato', 'criar_card_crm', 'alterar_card_crm', 'anotar_card', 'marcar_resultado_card', 'ler_atividade_agentes', 'ler_numeros_atendimento'].includes(k))).toBe(true);
    expect(Object.keys(rows.find((p) => p.nome === 'Atendimento geral').habilidades).sort()).toEqual(['alterar_card_crm', 'anotar_card', 'atualizar_contato', 'concluir_atendimento', 'consultar_base', 'consultar_contato', 'criar_card_crm', 'interpretar_datas', 'marcar_resultado_card', 'transferir_para_atendente', 'transferir_para_equipe']);
  });

  it('não sobrescreve perfil editado pela Upp nem recria um apagado em duplicidade', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    await dono.query(`UPDATE pg_temp.agent_profiles SET nome = 'Meu perfil', todas_empresas = true WHERE nome = 'Pré-vendas'`);
    expect(await r.aplicarCatalogoBase(dono, { apenasImplementadas: true })).toMatchObject({ agent_profiles: 0 });
    const { rows } = await dono.query(`SELECT nome, todas_empresas FROM pg_temp.agent_profiles WHERE nome IN ('Atendimento geral', 'Meu perfil', 'Pré-vendas') ORDER BY nome`);
    expect(rows).toEqual([{ nome: 'Atendimento geral', todas_empresas: false }, { nome: 'Meu perfil', todas_empresas: true }]);
    expect((await dono.query('SELECT count(*)::int AS n FROM pg_temp.agent_profiles')).rows[0].n).toBe(11);
  });

  it('rodar duas vezes não duplica nem sobrescreve o que a Upp ajustou', async () => {
    await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    await dono.query(`UPDATE pg_temp.skills SET habilitada = false, nome = 'Ajustada pela Upp' WHERE chave = 'consultar_base'`);
    await dono.query(`UPDATE pg_temp.settings SET valor = '90'::jsonb WHERE chave = 'motor.tempo_limite_s'`);
    await dono.query(`UPDATE pg_temp.settings SET valor = '5'::jsonb WHERE chave = 'teste.cota_diaria_mensagens'`);

    const segunda = await r.aplicarCatalogoBase(dono, { apenasImplementadas: true });
    expect(segunda).toEqual({ skills: 0, settings: 0, agent_profiles: 0 });

    expect((await dono.query('SELECT count(*)::int AS n FROM pg_temp.skills')).rows[0].n).toBe(13);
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
