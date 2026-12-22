// O objetivo na etapa "Quem é o agente" (DEV-364, E4.1): o passo 1 diz qual é o objetivo do agente, só para leitura, e o atalho leva à etapa
// do objetivo quando há o que escolher. A escolha continua só no passo 2.
// Os testes criam os próprios modelos de catálogo (como a Upp, pela API), liberam para todas as empresas e os desativam no fim.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, entrarComo, entrarComoEquipe, sufixo, type ClienteApi } from './ajudantes';

// Textos aprovados pelo João em 22/12 (docs/especificacoes/textos-para-aprovar.md, seção 29).
const TROCAR = 'Trocar o objetivo';
const ESCOLHER = 'Escolher o objetivo';
const SEM_ESCOLHA = 'O objetivo é escolhido na próxima etapa.';
const RETIRADO = 'O objetivo escolhido não está mais disponível. Escolha outro objetivo.';

const pergunta = [{ id: 'foco', texto: 'O que o agente deve priorizar?', tipo: 'texto' }];
const ATENDER = { id: 'zz-atender', titulo: 'Atender bem', descricao: 'Responde as dúvidas de quem chega.', exemplos: ['Pergunta o que a pessoa precisa.'], perguntas: pergunta };
const ENCAMINHAR = { id: 'zz-encaminhar', titulo: 'Encaminhar', descricao: 'Passa a conversa para a equipe.', exemplos: [], perguntas: [] };
const SEM_DESCRICAO = { id: 'zz-seco', titulo: 'Só o título', descricao: '', exemplos: [], perguntas: pergunta };

interface Opcoes {
  /** Permissão do campo do objetivo no perfil. */
  permissao?: 'edicao' | 'leitura' | 'oculto';
  escolhido?: string;
}

let api: ClienteApi;
let upp: ClienteApi;
const criados: string[] = [];
const modelos: Array<{ id: string; definicao: Record<string, unknown> }> = [];

const menu = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' });
const etapa = (page: Page, nome: RegExp) => menu(page).getByRole('button', { name: nome });
const etapaAtual = (page: Page) => menu(page).locator('[aria-current="step"] .u-editor__etapa-nome');
const sobre = (page: Page) => page.getByRole('region', { name: 'Sobre este agente' });
const atalho = (page: Page) => sobre(page).getByRole('button');
const grupoObjetivo = (page: Page) => page.getByRole('group', { name: /Escolha o que este agente/ });
const salvou = (page: Page, id: string) => page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH' && r.ok());

async function criarModelo(objetivos: unknown[], { permissao = 'edicao', escolhido }: Opcoes = {}): Promise<{ id: string; definicao: Record<string, unknown> }> {
  const base = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...resto } = base;
  const { 'objetivo.descricao': _d, ...permissoes } = resto.permissoes as Record<string, string>;
  const definicao = {
    ...resto,
    nome: `ZZ E2E quem objetivo ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos,
    obrigatorios: ((resto.obrigatorios as string[] | undefined) ?? []).filter((o) => o !== 'objetivo.id'),
    permissoes: { ...permissoes, 'objetivo.id': permissao, 'objetivo.respostas': permissao },
    padroes: { ...resto.padroes, objetivo: { id: escolhido ?? null, respostas: {} } },
  };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  const modelo = { id: criado.corpo.id as string, definicao };
  modelos.push(modelo);
  const liberado = await upp.put(`/profiles/${modelo.id}/tenants`, { todasEmpresas: true, tenantIds: [] });
  expect(liberado.status, JSON.stringify(liberado.corpo)).toBe(200);
  return modelo;
}

async function criarAgente(perfilId: string, objetivo?: string): Promise<string> {
  const r = await api.post('/agents', { perfilId, nome: `E2E quem objetivo ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  if (objetivo) {
    const g = await api.patch(`/agents/${r.corpo.id}/draft`, { patch: { 'objetivo.id': objetivo }, revisaoBase: r.corpo.revisaoRascunho });
    expect(g.status, JSON.stringify(g.corpo)).toBe(200);
  }
  return r.corpo.id as string;
}

async function abrir(page: Page, id: string, raiz = '/agentes'): Promise<void> {
  await page.goto(`${raiz}/${id}`);
  await aguardarCasca(page);
  await expect(sobre(page)).toBeVisible();
}

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
});
test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  for (const m of modelos) await upp.put(`/profiles/${m.id}`, { ...m.definicao, ativo: false });
});
test.beforeEach(async ({ context, page }) => {
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('um objetivo só: título e descrição no passo 1, sem atalho, com ou sem a etapa do objetivo', async ({ page }) => {
  for (const { objetivo, temEtapa } of [{ objetivo: ATENDER, temEtapa: true }, { objetivo: ENCAMINHAR, temEtapa: false }]) {
    await abrir(page, await criarAgente((await criarModelo([objetivo])).id));
    await expect(sobre(page).getByText('Objetivo do agente', { exact: true })).toBeVisible();
    await expect(sobre(page).getByText(objetivo.titulo, { exact: true })).toBeVisible();
    await expect(sobre(page).getByText(objetivo.descricao, { exact: true })).toBeVisible();
    await expect(atalho(page)).toHaveCount(0);
    await expect(etapa(page, /Objetivo/)).toHaveCount(temEtapa ? 1 : 0);
    // Os exemplos continuam só no passo 2, e a escolha também.
    await expect(page.getByText('Exemplos:', { exact: true })).toHaveCount(0);
    await expect(page.locator('section.u-editor__cartao').getByRole('radio')).toHaveCount(0);
  }
});

test('vários objetivos: o atalho leva ao passo 2 pelo teclado, e a troca aparece no passo 1 sem recarregar', async ({ page }) => {
  const id = await criarAgente((await criarModelo([ATENDER, ENCAMINHAR])).id, ATENDER.id);
  await abrir(page, id);
  await page.evaluate(() => { (window as unknown as { semRecarga: boolean }).semRecarga = true; });
  await expect(sobre(page).getByText(ATENDER.titulo, { exact: true })).toBeVisible();

  await sobre(page).getByRole('button', { name: TROCAR }).focus();
  await page.keyboard.press('Enter');
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  // O foco vai para o título da etapa: o leitor de tela anuncia onde a pessoa está.
  await expect(page.locator('#titulo-etapa')).toBeFocused();
  await expect(grupoObjetivo(page).getByRole('radio', { name: /Atender bem/ })).toBeChecked();

  const gravou = salvou(page, id);
  await expect(async () => grupoObjetivo(page).getByRole('radio', { name: /Encaminhar/ }).check({ force: true, timeout: 2_000 })).toPass();
  await gravou;
  await etapa(page, /Quem é/).click();
  await expect(sobre(page).getByText(ENCAMINHAR.titulo, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText(ENCAMINHAR.descricao, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText(ATENDER.titulo, { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { semRecarga?: boolean }).semRecarga)).toBe(true);
});

test('nenhum objetivo escolhido: diz que é na próxima etapa e o atalho leva até ela', async ({ page }) => {
  await abrir(page, await criarAgente((await criarModelo([ATENDER, ENCAMINHAR])).id));
  await expect(sobre(page).getByText(SEM_ESCOLHA, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText(ATENDER.titulo)).toHaveCount(0);
  await sobre(page).getByRole('button', { name: ESCOLHER }).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  await expect(grupoObjetivo(page).getByRole('radio')).toHaveCount(2);
});

test('objetivo retirado do catálogo: não aparece como válido, a pendência continua e o atalho leva à escolha', async ({ page }) => {
  const modelo = await criarModelo([ATENDER, ENCAMINHAR]);
  const id = await criarAgente(modelo.id, ATENDER.id);
  const sem = await upp.put(`/profiles/${modelo.id}`, { ...modelo.definicao, objetivos: [ENCAMINHAR] });
  expect(sem.status, JSON.stringify(sem.corpo)).toBe(200);

  await abrir(page, id);
  await expect(sobre(page).getByText(RETIRADO, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText(ATENDER.titulo)).toHaveCount(0);
  await expect(sobre(page).getByText(ENCAMINHAR.titulo)).toHaveCount(0);
  await expect(etapa(page, /Objetivo/)).toContainText('1 pendência');
  await sobre(page).getByRole('button', { name: ESCOLHER }).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  await expect(page.locator('section.u-editor__cartao').getByText(RETIRADO, { exact: true })).toBeVisible();
  await expect(grupoObjetivo(page).getByRole('radio')).toHaveCount(1);
});

test('campo oculto pelo perfil ou modelo sem objetivos: nada do objetivo no passo 1', async ({ page }) => {
  for (const modelo of [await criarModelo([ATENDER, ENCAMINHAR], { permissao: 'oculto', escolhido: ATENDER.id }), await criarModelo([])]) {
    await abrir(page, await criarAgente(modelo.id));
    await expect(sobre(page).getByText(String(modelo.definicao.nome), { exact: true })).toBeVisible();
    await expect(sobre(page).getByText(/objetivo do agente|próxima etapa/i)).toHaveCount(0);
    await expect(sobre(page).getByText(ATENDER.titulo)).toHaveCount(0);
    await expect(atalho(page)).toHaveCount(0);
  }
});

test('campo definido pela Upp: mostra o objetivo com o selo, sem atalho', async ({ page }) => {
  await abrir(page, await criarAgente((await criarModelo([ATENDER, ENCAMINHAR], { permissao: 'leitura', escolhido: ATENDER.id })).id));
  await expect(sobre(page).getByText(ATENDER.titulo, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText(ATENDER.descricao, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText('Definido pela Upp')).toBeVisible();
  await expect(atalho(page)).toHaveCount(0);
});

test('agente arquivado (só leitura): mostra o objetivo, sem atalho', async ({ page }) => {
  const id = await criarAgente((await criarModelo([ATENDER, ENCAMINHAR])).id, ATENDER.id);
  await arquivarAgente(api, id);
  await abrir(page, id);
  await expect(sobre(page).getByText(ATENDER.titulo, { exact: true })).toBeVisible();
  await expect(sobre(page).getByText(ATENDER.descricao, { exact: true })).toBeVisible();
  await expect(atalho(page)).toHaveCount(0);
});

test('descrição vazia: só o título', async ({ page }) => {
  await abrir(page, await criarAgente((await criarModelo([SEM_DESCRICAO])).id));
  const campo = sobre(page).locator('.u-field');
  await expect(campo).toHaveText(`Objetivo do agente${SEM_DESCRICAO.titulo}`);
  await expect(campo.locator('p')).toHaveCount(0);
});

test('criação: com o passo 1 travado, o atalho não pula a etapa; sem a trava, ele abre', async ({ page }) => {
  // Uma pendência que trava o passo 1, simulada na resposta de /validation (nenhuma regra de hoje trava essa etapa).
  await page.route('**/api/agents/*/validation', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    const quem = corpo.etapas.find((e: { id: string }) => e.id === 'quem');
    quem.ok = false;
    quem.pendencias.push({ etapa: 'quem', campo: null, codigo: 'TRAVA_DE_TESTE', mensagem: 'Trava simulada.', bloqueia: 'publicacao' });
    await rota.fulfill({ response: resposta, json: corpo });
  });
  const id = await criarAgente((await criarModelo([ATENDER, ENCAMINHAR])).id);
  await abrir(page, id);
  const botao = sobre(page).getByRole('button', { name: ESCOLHER });
  await expect(etapa(page, /Objetivo/)).toHaveAttribute('aria-disabled', 'true');
  await expect(botao).toHaveAttribute('aria-disabled', 'true');
  await expect(botao).toHaveAccessibleDescription(/as etapas abrem em ordem/);
  await botao.click({ force: true });
  await botao.focus();
  await page.keyboard.press('Enter');
  await expect(etapaAtual(page)).toHaveText('Quem é');

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.reload();
  await aguardarCasca(page);
  await expect(botao).not.toHaveAttribute('aria-disabled', 'true');
  await botao.click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
});

for (const papel of ['MASTER', 'UPP'] as const) {
  test(`${papel} em atendimento: vê o mesmo objetivo e usa o mesmo atalho`, async ({ page, context }) => {
    const id = await criarAgente((await criarModelo([ATENDER, ENCAMINHAR])).id, ATENDER.id);
    await context.clearCookies();
    if (papel === 'MASTER') await entrarComo(context, 'upp');
    else await entrarComoEquipe(context);
    await abrir(page, id, `/upp/empresas/${COMPANY.alfa}/agentes`);
    await expect(sobre(page).getByText(ATENDER.titulo, { exact: true })).toBeVisible();
    await expect(sobre(page).getByText(ATENDER.descricao, { exact: true })).toBeVisible();
    await sobre(page).getByRole('button', { name: TROCAR }).click();
    await expect(etapaAtual(page)).toHaveText('Objetivo');
  });
}

test('celular: o objetivo cabe na tela e o atalho funciona', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await abrir(page, await criarAgente((await criarModelo([ATENDER, ENCAMINHAR])).id, ATENDER.id));
  await expect(sobre(page).getByText(ATENDER.titulo, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await sobre(page).getByRole('button', { name: TROCAR }).click();
  await expect(page.getByRole('combobox', { name: /Etapa 2 de/ })).toBeVisible();
  await expect(grupoObjetivo(page)).toBeVisible();
});
