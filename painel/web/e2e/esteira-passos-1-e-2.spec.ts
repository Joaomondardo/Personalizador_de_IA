// Passos 1 e 2 da esteira (G4; decisões do João de 20/12 e 21/12). O nome do agente é digitado uma vez, na criação, e vira o nome do
// agente (`identidade.nome`, o que o cliente vê no WhatsApp) e o nome da lista. No editor, "Quem é o agente" (passo 1) fica com o agente
// escolhido e o nome; o objetivo e as perguntas dele ganham etapa própria logo depois (passo 2). Só as telas mudam: nenhum campo do
// rascunho muda de nome ou de lugar.
// Os testes criam os próprios modelos de catálogo (como a Upp, pela API), liberam para todas as empresas e os desativam no fim.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let upp: ClienteApi;
const criados: string[] = [];
const modelos: Array<{ id: string; definicao: Record<string, unknown> }> = [];
/** Modelo fora da esteira (ids de objetivo que a esteira não conhece), com dois objetivos e o objetivo exigido para publicar. */
let foraDaEsteira = { id: '', nome: '' };
/** Modelo de Gestor (id `resumir`) com um objetivo só e sem perguntas: a etapa do objetivo não aparece. */
let gestor = { id: '', nome: '' };

const PERGUNTA = 'O que o agente deve priorizar?';
const DICA = 'É o nome que o cliente vê no WhatsApp.';
const DICA_GESTOR = 'É o nome que aparece quando você conversa com ele.';
const TITULO_PASSO_2 = 'O que o seu agente precisa conseguir?';

const menu = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' });
const etapaAtual = (page: Page) => menu(page).locator('[aria-current="step"] .u-editor__etapa-nome');
const nomesDasEtapas = (page: Page) => menu(page).locator('.u-editor__etapa-nome').allTextContents();
const proxima = (page: Page) => page.getByRole('button', { name: 'Próxima etapa' });
const campoNome = (page: Page) => page.getByRole('textbox', { name: /Nome do agente/ });
const grupoObjetivo = (page: Page) => page.getByRole('group', { name: /Escolha o que este agente/ });
const salvou = (page: Page, id: string) => page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH' && r.ok());

async function criarModelo(nome: string, objetivos: unknown[], exigirObjetivo: boolean) {
  const base = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...resto } = base;
  const { 'objetivo.descricao': _d, ...permissoes } = resto.permissoes as Record<string, string>;
  const obrigatorios = ((resto.obrigatorios as string[] | undefined) ?? []).filter((o) => o !== 'objetivo.id');
  const definicao = {
    ...resto,
    nome,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos,
    obrigatorios: exigirObjetivo ? [...obrigatorios, 'objetivo.id'] : obrigatorios,
    permissoes: { ...permissoes, 'objetivo.id': 'edicao', 'objetivo.respostas': 'edicao' },
    padroes: { ...resto.padroes, objetivo: { id: null, respostas: {} } },
  };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  const liberado = await upp.put(`/profiles/${criado.corpo.id}/tenants`, { todasEmpresas: true, tenantIds: [] });
  expect(liberado.status, JSON.stringify(liberado.corpo)).toBe(200);
  modelos.push({ id: criado.corpo.id, definicao });
  return { id: criado.corpo.id as string, nome };
}

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const s = sufixo();
  foraDaEsteira = await criarModelo(
    `ZZ E2E passos fora ${s}`,
    [
      { id: 'zz-atender', titulo: 'Atender bem', descricao: 'Responde as dúvidas de quem chega.', exemplos: [], perguntas: [{ id: 'foco', texto: PERGUNTA, tipo: 'texto' }] },
      { id: 'zz-encaminhar', titulo: 'Encaminhar', descricao: 'Passa a conversa para a equipe.', exemplos: [], perguntas: [] },
    ],
    true,
  );
  gestor = await criarModelo(`ZZ E2E passos gestor ${s}`, [{ id: 'resumir', titulo: 'Resumir o atendimento', descricao: 'Conta como está o atendimento.', exemplos: [], perguntas: [] }], false);
});

test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  for (const m of modelos) await upp.put(`/profiles/${m.id}`, { ...m.definicao, ativo: false });
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

async function novoAgente(page: Page, perfilId: string, nome = `E2E passos ${sufixo()}`) {
  const r = await api.post('/agents', { perfilId, nome });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${r.corpo.id}`);
  await aguardarCasca(page);
  await expect(etapaAtual(page)).toHaveText('Quem é');
  return { id: r.corpo.id as string, nome, criado: r.corpo };
}

test('passo 1 na criação: o nome é digitado uma vez e vira o nome do agente e o da lista; a dica muda nos Gestores', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/agentes');
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
  const dica = modal.locator('.u-help').filter({ hasText: 'Pode mudar depois.' });

  // A dica diz para que serve o nome. Num Gestor, quem conversa com o agente é a própria empresa.
  await modal.getByRole('radio', { name: new RegExp(foraDaEsteira.nome) }).check({ force: true });
  await expect(dica).toHaveText(`${DICA} Pode mudar depois.`);
  await modal.getByRole('radio', { name: new RegExp(gestor.nome) }).check({ force: true });
  await expect(dica).toHaveText(`${DICA_GESTOR} Pode mudar depois.`);
  await modal.getByRole('radio', { name: new RegExp(foraDaEsteira.nome) }).check({ force: true });
  await expect(dica).toHaveText(`${DICA} Pode mudar depois.`);

  const nome = `E2E passos ${sufixo()}`;
  await modal.getByRole('textbox', { name: /Nome do agente/ }).fill(nome);
  await modal.getByRole('button', { name: 'Criar agente' }).click();
  await expect(page).toHaveURL(/\/agentes\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  criados.push(id);

  // O editor abre no passo 1, com o agente escolhido e o nome já preenchido: não se digita de novo.
  await expect(etapaAtual(page)).toHaveText('Quem é');
  await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toBeVisible();
  await expect(page.locator('.u-agente-sobre__nome')).toHaveText(foraDaEsteira.nome);
  await expect(campoNome(page)).toHaveValue(nome);
  await expect(page.locator('section.u-editor__cartao').getByText(DICA, { exact: true })).toBeVisible();
  // O objetivo saiu do passo 1.
  await expect(grupoObjetivo(page)).toHaveCount(0);

  const detalhe = (await api.get(`/agents/${id}`)).corpo;
  expect(detalhe.nome).toBe(nome);
  expect(detalhe.config.identidade.nome).toBe(nome);
  // Com o nome dado na criação, não há pendência de nome.
  const pendencias = ((await api.get(`/agents/${id}/validation`)).corpo.etapas as Array<{ pendencias: Array<{ codigo: string }> }>).flatMap((e) => e.pendencias);
  expect(pendencias.map((p) => p.codigo)).not.toContain('NOME_OBRIGATORIO');
});

test('passo 1 no editor: trocar o nome muda o cabeçalho e a lista; a pendência do nome vazio aparece no passo 1', async ({ page }) => {
  const { id, nome } = await novoAgente(page, foraDaEsteira.id);
  const novoNome = `${nome} B`;
  let resposta = salvou(page, id);
  await campoNome(page).fill(novoNome);
  await resposta;
  await expect(page.getByRole('heading', { level: 1, name: novoNome })).toBeVisible();
  expect((await api.get(`/agents/${id}`)).corpo.nome).toBe(novoNome);

  // Nome apagado (o caso dos agentes criados antes desta mudança): a pendência aponta para o passo 1 e só trava a publicação.
  resposta = salvou(page, id);
  await campoNome(page).fill('');
  await resposta;
  const cartao = page.locator('section.u-editor__cartao');
  await expect(cartao.getByText('Dê um nome ao agente. É assim que ele se apresenta.')).toBeVisible();
  const v = (await api.get(`/agents/${id}/validation`)).corpo;
  const passo1 = (v.etapas as Array<{ id: string; pendencias: Array<{ codigo: string; campo: string; bloqueia?: string }> }>).find((e) => e.id === 'quem')!;
  expect(passo1.pendencias).toEqual([expect.objectContaining({ codigo: 'NOME_OBRIGATORIO', campo: 'identidade.nome', bloqueia: 'publicacao' })]);
  // O "Próxima etapa" segue liberado: o nome vazio não trava a navegação da criação.
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  await expect(page.getByRole('alert').filter({ hasText: 'Para continuar' })).toHaveCount(0);
});

test('passo 2: etapa própria logo depois do passo 1, com o objetivo e as perguntas; a trava da criação fica nela', async ({ page }) => {
  const { id } = await novoAgente(page, foraDaEsteira.id);
  await expect.poll(async () => (await nomesDasEtapas(page)).slice(0, 4)).toEqual(['Quem é', 'Objetivo', 'Tom e identidade', 'Produtos']);
  // A ordem das pendências de /validation acompanha as etapas.
  const etapasDaApi = ((await api.get(`/agents/${id}/validation`)).corpo.etapas as Array<{ id: string }>).map((e) => e.id);
  expect(etapasDaApi.slice(0, 3)).toEqual(['quem', 'objetivo', 'identidade']);

  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  // Modelo fora da esteira: título genérico. Subtítulo sem falar em botões.
  const cartao = page.locator('section.u-editor__cartao');
  await expect(cartao.getByRole('heading', { level: 2, name: TITULO_PASSO_2 })).toBeVisible();
  await expect(cartao.locator('.u-card__desc')).toHaveText('É isso que faz o agente trabalhar do jeito da sua empresa.');
  await expect(cartao.getByText(/botões/i)).toHaveCount(0);
  // O agente escolhido e o nome ficaram no passo 1.
  await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toHaveCount(0);
  await expect(campoNome(page)).toHaveCount(0);
  await expect(grupoObjetivo(page).getByRole('radio')).toHaveCount(2);

  // Este modelo exige o objetivo: sem escolher, o "Próxima etapa" não avança e diz o que falta.
  await proxima(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Para continuar, resolva o item que falta nesta etapa.' })).toBeVisible();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  await expect(menu(page).getByRole('button', { name: /Tom e identidade/ })).toHaveAttribute('aria-disabled', 'true');

  let resposta = salvou(page, id);
  await expect(async () => grupoObjetivo(page).getByRole('radio', { name: /Atender bem/ }).check({ force: true, timeout: 2_000 })).toPass();
  await resposta;
  await expect(page.getByRole('heading', { name: 'Perguntas sobre o objetivo' })).toBeVisible();
  resposta = salvou(page, id);
  await page.getByRole('textbox', { name: new RegExp(PERGUNTA.replace('?', '\\?')) }).fill('Quem pede orçamento.');
  await resposta;
  expect((await api.get(`/agents/${id}`)).corpo.config.objetivo).toEqual({ id: 'zz-atender', respostas: { foco: 'Quem pede orçamento.' } });

  // Com o objetivo escolhido, segue para a Identidade, que não pede mais o nome.
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Tom e identidade');
  await expect(campoNome(page)).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Saudação/ })).toBeVisible();
  await expect(page.locator('section.u-editor__cartao .u-card__desc')).toHaveText('O jeito de falar do agente, como ele cumprimenta, se despede e assina as mensagens.');
});

test('modelo com um objetivo só e sem perguntas: a etapa do objetivo não aparece e o passo 1 leva direto à Identidade', async ({ page }) => {
  const { criado } = await novoAgente(page, gestor.id);
  // O objetivo único já nasce escolhido: não há o que decidir.
  expect(criado.config.objetivo.id).toBe('resumir');
  await expect.poll(async () => (await nomesDasEtapas(page)).slice(0, 3)).toEqual(['Quem é', 'Tom e identidade', 'Produtos']);
  await expect(menu(page).getByRole('button', { name: /Objetivo/ })).toHaveCount(0);
  // Num Gestor, a dica do nome é a de quem conversa com ele.
  await expect(page.locator('section.u-editor__cartao').getByText(DICA_GESTOR, { exact: true })).toBeVisible();
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Tom e identidade');
});

test('etapa do objetivo escondida: a pendência dela aparece no passo 1, onde o cliente a vê', async ({ page }) => {
  // Caso real: modelo com objetivos e o campo do objetivo escondido do cliente. A API continua mandando a pendência na etapa do objetivo.
  // Aqui a resposta de /validation é simulada sobre o agente do modelo de Gestor, que não mostra a etapa.
  await page.route('**/api/agents/*/validation', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    const objetivo = corpo.etapas.find((e: { id: string }) => e.id === 'objetivo');
    objetivo.ok = false;
    objetivo.pendencias.push({ etapa: 'objetivo', campo: 'objetivo.id', codigo: 'SEM_OBJETIVO', mensagem: 'Escolha um objetivo para o agente saber o que priorizar.' });
    await rota.fulfill({ response: resposta, json: corpo });
  });
  await novoAgente(page, gestor.id);
  await expect(menu(page).getByRole('button', { name: /Objetivo/ })).toHaveCount(0);
  await expect(page.locator('section.u-editor__cartao').getByText('Escolha um objetivo para o agente saber o que priorizar.')).toBeVisible();
});

test('agente da esteira: o título do passo 2 é o do agente (SDR)', async ({ page }) => {
  const sdr = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'SDR');
  test.skip(!sdr, 'O modelo "SDR" do seed não está no catálogo da Demo Alfa.');
  await novoAgente(page, sdr.id);
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  await expect(page.locator('section.u-editor__cartao').getByRole('heading', { level: 2, name: 'O que o seu SDR precisa conseguir?' })).toBeVisible();
  // No celular, o seletor de etapas mostra o mesmo título.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('combobox', { name: /Etapa 2 de/ })).toContainText('2. O que o seu SDR precisa conseguir?');
});
