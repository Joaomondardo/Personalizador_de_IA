// Revisão obrigatória ao publicar e ao restaurar: ninguém publica nem substitui o rascunho olhando uma tela desatualizada.
// HTTP real (AppModule inteiro) num banco DESCARTÁVEL, com o provedor de demonstração: nenhuma chamada externa.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type AppDescartavel, chamar, cookieDeCliente, subirApp } from '../../acesso/tests/app-descartavel';
import { REGRAS_PROTEGIDAS_PADRAO } from '../../perfis/domain/campos';
import { HORARIO_DE_TESTE } from './fixtures';
import { configBase, LIMITES_BASE, perfilBase } from '../../perfis/tests/fixtures';

let a: AppDescartavel;
let cookie: string;
const perfilId = randomUUID();
const provedorId = randomUUID();
let agenteId: string;

const get = async (caminho: string) => (await chamar(a, cookie, 'GET', caminho)).corpo as any;
const post = (caminho: string, corpo: unknown) => chamar(a, cookie, 'POST', caminho, corpo);
const agente = () => get(`/agents/${agenteId}`);
const revisao = async (): Promise<number> => (await agente()).revisaoRascunho;
const publicar = (corpo: Record<string, unknown>) => post(`/agents/${agenteId}/publish`, corpo);
const restaurar = (numero: number, corpo: Record<string, unknown>) => post(`/agents/${agenteId}/versions/${numero}/restore`, corpo);
const salvar = async (saudacao: string) => {
  const r = await chamar(a, cookie, 'PATCH', `/agents/${agenteId}/draft`, { patch: { 'identidade.saudacao': saudacao }, revisaoBase: await revisao() });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
};

/** Tudo o que uma recusa não pode mudar: a linha do agente (rascunho e versão vigente), as versões, as revisões, os vínculos e a auditoria. */
async function retrato(): Promise<unknown> {
  const q = async (sql: string) => (await a.dono.query(sql, [agenteId])).rows;
  return {
    agente: await q('SELECT * FROM agents WHERE id = $1'),
    versoes: await q('SELECT id, numero, hash FROM agent_versions WHERE agent_id = $1 ORDER BY numero'),
    revisoes: await q('SELECT count(*)::int AS n FROM draft_revisions WHERE agent_id = $1'),
    vinculos: await q('SELECT * FROM agent_knowledge_links WHERE agent_id = $1 ORDER BY base_id'),
    auditoria: await q('SELECT id, tipo FROM audit_logs WHERE entidade_id::text = $1 ORDER BY criado_em, id'),
  };
}

/** Faz a chamada e confere que nada mudou no banco. */
async function recusada(chamada: () => ReturnType<typeof post>) {
  const antes = await retrato();
  const r = await chamada();
  expect(await retrato()).toEqual(antes);
  return r;
}

beforeAll(async () => {
  a = await subirApp({ masters: [], quantidadeDeClientes: 1 });
  cookie = cookieDeCliente(a, a.clientes[0] as string);
  await a.dono.query(`INSERT INTO providers (id, nome, tipo, ativo, modelos, atualizado_em) VALUES ($1, 'Demonstração', 'demonstracao', true, $2::jsonb, now())`, [
    provedorId,
    JSON.stringify([{ id: 'demo', nome: 'Demonstração', raciocinio: false, esforcos: [], formatacao: true }]),
  ]);
  const base = configBase() as Record<string, any>;
  const padroes = {
    ...base,
    habilidades: { ativas: [] },
    formatacao: { ...base.formatacao, modelo: 'demo' },
    ia: { ...base.ia, provedorId, modelo: 'demo', esforco: null },
  };
  const perfil = perfilBase();
  await a.dono.query(
    `INSERT INTO agent_profiles (id, nome, descricao, funcao, idioma, regras_protegidas, padroes, permissoes, habilidades, limites, ativo, todas_empresas, situacao_catalogo, atualizado_em)
     VALUES ($1, 'Perfil da revisão', '', 'Função fictícia', 'português do Brasil', $2, $3, $4, $5, $6, true, true, 'PUBLICADO', now())`,
    [perfilId, JSON.stringify(REGRAS_PROTEGIDAS_PADRAO), JSON.stringify(padroes), JSON.stringify(perfil.permissoes), JSON.stringify(perfil.habilidades), JSON.stringify(LIMITES_BASE)],
  );
  // Publicar exige os dados da empresa publicados (21/12); dados fictícios.
  const empresa = await get('/tenants/atual/empresa');
  const g = await chamar(a, cookie, 'PATCH', '/tenants/atual/empresa', { revisaoBase: empresa.rascunho.revisao, razaoSocial: 'Empresa da Revisão Ltda', nomeFantasia: 'Empresa da Revisão', cnpj: '11222333000181' });
  expect(g.status, JSON.stringify(g.corpo)).toBe(200);
  const p = await post('/tenants/atual/empresa/publish', { nota: 'Preparo do teste' });
  expect([200, 201], JSON.stringify(p.corpo)).toContain(p.status);
}, 240_000);

afterAll(async () => {
  await a?.encerrar();
}, 90_000);

beforeEach(async () => {
  const r = await post('/agents', { perfilId, nome: `Revisão ${randomUUID().slice(0, 6)}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  agenteId = r.corpo.id as string;
  // Publicar exige o horário da equipe (21/12).
  const h = await chamar(a, cookie, 'PATCH', `/agents/${agenteId}/draft`, { patch: { 'horarios.faixas': HORARIO_DE_TESTE.faixas }, revisaoBase: await revisao() });
  expect(h.status, JSON.stringify(h.corpo)).toBe(200);
});

/** Agente com a versão 1 publicada e o rascunho já diferente dela. */
async function comVersaoUm() {
  const p = await publicar({ nota: 'Versão 1', revisaoBase: await revisao() });
  expect(p.status, JSON.stringify(p.corpo)).toBe(200);
  await salvar('Olá! Rascunho depois da versão 1.');
}

describe('publicar', () => {
  it('sem revisaoBase: 400 REVISAO_OBRIGATORIA e nenhuma versão criada', async () => {
    const r = await recusada(() => publicar({ nota: 'Sem revisão' }));
    expect(r).toMatchObject({ status: 400, corpo: { codigo: 'REVISAO_OBRIGATORIA' } });
    expect(await get(`/agents/${agenteId}/versions`)).toEqual([]);
  });

  it('sem revisaoBase depois da primeira versão: 400 e a versão vigente continua a mesma', async () => {
    await comVersaoUm();
    expect(await recusada(() => publicar({ nota: 'Sem revisão' }))).toMatchObject({ status: 400, corpo: { codigo: 'REVISAO_OBRIGATORIA' } });
    expect((await agente()).versaoPublicada.numero).toBe(1);
  });

  it('revisaoBase com valor que não é número: 400 DADOS_INVALIDOS (o campo veio, mas está errado)', async () => {
    expect(await recusada(() => publicar({ nota: 'x', revisaoBase: 'um' }))).toMatchObject({ status: 400, corpo: { codigo: 'DADOS_INVALIDOS' } });
  });

  it('duas abas: a aba A salva e a aba B publica com a revisão antiga: 409, nada publicado', async () => {
    await comVersaoUm();
    const abaB = await revisao();
    await salvar('Olá! A aba A salvou.');
    const r = await recusada(() => publicar({ nota: 'Aba B', revisaoBase: abaB }));
    expect(r).toMatchObject({ status: 409, corpo: { codigo: 'RASCUNHO_DESATUALIZADO' } });
  });

  it('clique duplo: duas publicações com a mesma revisão geram UMA versão; a segunda volta SEM_ALTERACOES', async () => {
    const revisaoBase = await revisao();
    expect((await publicar({ nota: 'Clique 1', revisaoBase })).status).toBe(200);
    expect(await recusada(() => publicar({ nota: 'Clique 2', revisaoBase }))).toMatchObject({ status: 409, corpo: { codigo: 'SEM_ALTERACOES' } });
    expect(await get(`/agents/${agenteId}/versions`)).toHaveLength(1);
  });

  it('clique duplo de verdade (as duas chamadas ao mesmo tempo): também UMA versão', async () => {
    const revisaoBase = await revisao();
    const rs = await Promise.all([publicar({ nota: 'Clique 1', revisaoBase }), publicar({ nota: 'Clique 2', revisaoBase })]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(rs.find((r) => r.status === 409)!.corpo.codigo).toBe('SEM_ALTERACOES');
    expect(await get(`/agents/${agenteId}/versions`)).toHaveLength(1);
  });
});

describe('restaurar uma versão', () => {
  it('sem revisaoBase: 400 REVISAO_OBRIGATORIA e o rascunho fica intacto', async () => {
    await comVersaoUm();
    const r = await recusada(() => restaurar(1, { confirmar: true }));
    expect(r).toMatchObject({ status: 400, corpo: { codigo: 'REVISAO_OBRIGATORIA' } });
    expect((await agente()).config.identidade.saudacao).toBe('Olá! Rascunho depois da versão 1.');
  });

  it('duas abas: a aba A salva e a aba B restaura com a revisão antiga: 409, com ou sem confirmar, e nada muda', async () => {
    await comVersaoUm();
    const abaB = await revisao();
    await salvar('Olá! A aba A salvou.');
    for (const extra of [{}, { confirmar: true }]) {
      const r = await recusada(() => restaurar(1, { ...extra, revisaoBase: abaB }));
      expect(r, JSON.stringify(extra)).toMatchObject({ status: 409, corpo: { codigo: 'RASCUNHO_DESATUALIZADO' } });
    }
    expect((await agente()).config.identidade.saudacao).toBe('Olá! A aba A salvou.');
  });

  it('salvar e restaurar ao mesmo tempo com a mesma revisão: só um passa (a trava é a mesma linha do agente)', async () => {
    await comVersaoUm();
    const revisaoBase = await revisao();
    const rs = await Promise.all([
      chamar(a, cookie, 'PATCH', `/agents/${agenteId}/draft`, { patch: { 'identidade.saudacao': 'Olá! Corrida.' }, revisaoBase }),
      restaurar(1, { confirmar: true, revisaoBase }),
    ]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await revisao()).toBe(revisaoBase + 1);
  });

  it('com a revisão certa: continua pedindo confirmação, restaura, não publica, e publicar sem testar segue permitido (P14)', async () => {
    await comVersaoUm();
    const revisaoBase = await revisao();
    expect(await recusada(() => restaurar(1, { revisaoBase }))).toMatchObject({ status: 409, corpo: { codigo: 'CONFIRMACAO_NECESSARIA' } });
    expect((await publicar({ nota: 'Versão 2, sem teste', revisaoBase })).status).toBe(200);
    const r = await restaurar(1, { revisaoBase });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    expect(r.corpo).toMatchObject({ revisaoRascunho: revisaoBase + 1, testeValido: false, versaoPublicada: { numero: 2 } });
    const p = await publicar({ nota: 'Volta à versão 1, sem teste', revisaoBase: r.corpo.revisaoRascunho });
    expect(p.status, JSON.stringify(p.corpo)).toBe(200);
    expect((p.corpo.versao as { numero: number }).numero).toBe(3);
  });
});
