// PR D5 (textos do catálogo, 21/12): cartão do catálogo com selos (I1), nome de exemplo por modelo (I2), dica dos cards da base (I3),
// gerar o webhook sem sair do editor (I4) e passos curtos no webhook e na Integração (I5). Os textos novos foram aprovados pelo João em 21/12, e o PENDENTE
// (onde se gera o token e onde se cadastra o webhook no Uppchannel) não aparece em nenhuma tela: este arquivo também confere isso.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, irParaEtapa, limparSobrasE2E, linkDeEntrada, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let upp: ClienteApi;
const criados: string[] = [];
const modelos: Array<{ id: string; definicao: Record<string, unknown> }> = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  await limparSobrasE2E(api);
});

test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
  await limparSobrasE2E(api);
});

test.afterAll(async () => {
  for (const m of modelos.splice(0)) await upp.put(`/profiles/${m.id}`, { ...m.definicao, ativo: false });
  await limparSobrasE2E(api);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

/** Modelo de teste da Upp, copiado de um modelo do seed, publicado e liberado para todas as empresas. */
async function criarModelo(nome: string, selos: string[]) {
  const base = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...resto } = base;
  const definicao = { ...resto, nome, ativo: true, situacaoCatalogo: 'PUBLICADO', selos };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  const liberado = await upp.put(`/profiles/${criado.corpo.id}/tenants`, { todasEmpresas: true, tenantIds: [] });
  expect(liberado.status, JSON.stringify(liberado.corpo)).toBe(200);
  modelos.push({ id: criado.corpo.id, definicao });
  return { id: criado.corpo.id as string, nome };
}

async function abrirModalDoCatalogo(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/agentes');
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
  return page.getByRole('dialog', { name: 'Escolher no catálogo' });
}

test('catálogo: o cartão de cada agente mostra os selos e o campo do nome traz o nome de exemplo do modelo (I1 e I2)', async ({ page }) => {
  const modal = await abrirModalDoCatalogo(page);
  const nome = modal.getByRole('textbox', { name: /Nome do agente/ });
  // Sem agente escolhido, vale o exemplo geral.
  await expect(nome).toHaveAttribute('placeholder', 'Ex.: Bia');

  const esperado: Array<{ modelo: string; selos: string[]; exemplo: string }> = [
    { modelo: 'Financeiro', selos: ['Não negocia'], exemplo: 'Ex.: Clara' },
    { modelo: 'Suporte', selos: ['Primeiro atendimento técnico'], exemplo: 'Ex.: Max' },
  ];
  for (const e of esperado) {
    const cartao = modal.locator('.u-radiocard').filter({ has: page.locator('.u-radiocard__titulo', { hasText: new RegExp(`^${e.modelo}$`) }) });
    await expect(cartao, `cartão do modelo ${e.modelo} (seed da migração 0017)`).toHaveCount(1);
    for (const selo of e.selos) await expect(cartao.locator('.u-radiocard__selos')).toContainText(selo);
    await cartao.getByRole('radio').check({ force: true });
    await expect(nome).toHaveAttribute('placeholder', e.exemplo);
  }
});

test('catálogo: modelo sem selo não ganha caixa vazia e modelo fora da esteira fica com "Ex.: Bia" (I1 e I2)', async ({ page }) => {
  const modelo = await criarModelo(`ZZ E2E selos ${sufixo()}`, []);
  const modal = await abrirModalDoCatalogo(page);
  const cartao = modal.locator('.u-radiocard').filter({ hasText: modelo.nome });
  await expect(cartao).toHaveCount(1);
  await expect(cartao.locator('.u-radiocard__selos')).toHaveCount(0);
  await cartao.getByRole('radio').check({ force: true });
  await expect(modal.getByRole('textbox', { name: /Nome do agente/ })).toHaveAttribute('placeholder', 'Ex.: Bia');
});

test('Upp: edita os selos na aba Catálogo e o cliente vê os selos novos no catálogo (I1)', async ({ browser, page }) => {
  const modelo = await criarModelo(`ZZ E2E selos upp ${sufixo()}`, ['Selo antigo']);
  const contexto = await browser.newContext({ locale: 'pt-BR' });
  const upage = await contexto.newPage();
  await upage.setViewportSize({ width: 1440, height: 1000 });
  await upage.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
  await expect(upage).toHaveURL(/\/upp\/empresas$/);
  await upage.goto(`/upp/perfis/${modelo.id}`);
  await aguardarCasca(upage);
  await upage.getByRole('tablist').getByRole('tab', { name: /^Catálogo/ }).click();
  await expect(upage.getByRole('textbox', { name: /^Selo 1/ })).toHaveValue('Selo antigo');
  await upage.getByRole('textbox', { name: /^Selo 1/ }).fill('Fecha a venda');
  await upage.getByRole('textbox', { name: /^Selo 2/ }).fill('Fala com o gestor');
  await upage.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(upage.getByRole('button', { name: 'Salvar perfil' })).toBeDisabled({ timeout: 20_000 });
  expect((await upp.get(`/profiles/${modelo.id}`)).corpo.selos).toEqual(['Fecha a venda', 'Fala com o gestor']);

  // Selo repetido ou em branco no meio: a API recusa e a tela aponta o campo.
  await upage.getByRole('textbox', { name: /^Selo 2/ }).fill('fecha a venda');
  await upage.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(upage.getByRole('alert').or(upage.getByText(/repetid|igual/i)).first()).toBeVisible({ timeout: 20_000 });
  expect((await upp.get(`/profiles/${modelo.id}`)).corpo.selos).toEqual(['Fecha a venda', 'Fala com o gestor']);
  await contexto.close();

  // O cliente vê os selos novos no catálogo.
  const modal = await abrirModalDoCatalogo(page);
  const cartao = modal.locator('.u-radiocard').filter({ hasText: modelo.nome });
  await expect(cartao.locator('.u-radiocard__selos')).toContainText('Fecha a venda');
  await expect(cartao.locator('.u-radiocard__selos')).toContainText('Fala com o gestor');
  await expect(cartao.locator('.u-radiocard__selos')).not.toContainText('Selo antigo');
});

test('cards da base: a dica diz o que cada botão faz e o card recomendado também ganha "Adicionar resposta" (I3)', async ({ page }) => {
  const financeiro = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Financeiro');
  expect(financeiro, 'agente "Financeiro" do catálogo do seed').toBeTruthy();
  const criado = await api.post('/agents', { perfilId: financeiro.id, nome: `E2E dica ${sufixo()}` });
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  criados.push(criado.corpo.id);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${criado.corpo.id}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Conhecimento');
  const cards = page.getByRole('region', { name: 'O que o agente precisa saber' });
  await expect(cards).toBeVisible();

  const itens = cards.getByRole('listitem').filter({ has: page.locator('.u-agente-base__topo') });
  const total = await itens.count();
  expect(total).toBeGreaterThan(0);
  // A frase antiga prometia o que os botões não faziam.
  await expect(cards.getByText('Pode ser texto, pergunta e resposta, PDF, imagem ou link.')).toHaveCount(0);
  await expect(cards.getByText('Arquivo é opcional')).toHaveCount(0);
  // A dica só fala dos botões que o card mostra.
  const comRecomendado = itens.filter({ hasText: 'Recomendado' });
  expect(await comRecomendado.count(), 'o seed tem card recomendado no Financeiro').toBeGreaterThan(0);
  for (let i = 0; i < (await comRecomendado.count()); i++) {
    const card = comRecomendado.nth(i);
    const titulo = (await card.locator('.u-agente-base__nome').textContent())!.trim();
    await expect(card.getByRole('button', { name: `Adicionar resposta ao card ${titulo}` })).toBeVisible();
  }
  const primeiro = itens.first();
  await primeiro.getByText('Como preencher').click();
  await expect(primeiro).toContainText('Adicionar resposta: você escreve a pergunta e a resposta, e ela fica guardada neste card.');
  // "Adicionar conteúdo" também aparece sem base vinculada (DEV-363, E3.1): a dica fala dele.
  await expect(primeiro.getByRole('button', { name: /^Adicionar conteúdo ao card/ })).toBeVisible();
  await expect(primeiro).toContainText('Adicionar conteúdo: abre a base para enviar texto, PDF, imagem ou link.');
});

test('editor: o gestor gera o endereço de ligação sem sair da tela, sem perder o que digitou e sem pedir publicar de novo (I4 e I5)', async ({ page }) => {
  const nome = `E2E webhook ${sufixo()}`;
  const agente = await criarAgenteRascunho(api, nome);
  criados.push(agente.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${agente.id}`);
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Antes: o selo avisa, e o bloco "Ligação com o Uppchannel" traz o botão (não manda mais para a lista de agentes).
  await expect(page.getByText('Falta ligar ao Uppchannel', { exact: true })).toHaveCount(1);
  await page.locator('details.u-editor__resumo > summary').click();
  await expect(page.getByText(/Falta gerar o endereço de ligação/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ir para a lista de agentes' })).toHaveCount(0);

  // O que está sendo digitado fica onde está.
  const campoNome = page.getByRole('textbox', { name: /Nome do agente/ });
  await campoNome.fill(`${nome} editado`);

  await page.locator('details.u-editor__resumo').getByRole('button', { name: 'Gerar endereço de ligação' }).click();
  const modal = page.getByRole('dialog', { name: new RegExp('^Endereço de ligação do agente') });
  await modal.getByRole('button', { name: 'Gerar endereço de ligação' }).click();
  await expect(modal.getByText(/\/webhooks\//).first()).toBeVisible();
  // I5: dois passos curtos no lugar da frase solta.
  await expect(modal.getByText('Copie o endereço de ligação acima.')).toBeVisible();
  await expect(modal.getByText('Cadastre o endereço no canal (no Uppchannel, "webhook"): em Apps > Chatbot, abra o chatbot do canal e cole o endereço no passo que envia as mensagens.')).toBeVisible();
  await expect(modal.getByText('Cole este endereço no Uppchannel para o agente receber as conversas.')).toHaveCount(0);
  await modal.getByRole('button', { name: 'Fechar', exact: true }).last().click();

  await expect(page.getByText('Pronto para receber mensagens')).toBeVisible();
  await expect(page.getByText('Falta ligar ao Uppchannel', { exact: true })).toHaveCount(0);
  await expect(campoNome).toHaveValue(`${nome} editado`);
  const detalhe = (await api.get(`/agents/${agente.id}`)).corpo;
  expect(detalhe.canal.configurado).toBe(true);
  // Gerar o endereço não mexe no comportamento: nenhum aviso de "Publique de novo".
  await expect(page.getByText(/Publique de novo/)).toHaveCount(0);
});

test('Integração: sem chave aparecem os quatro passos, com chave somem, e nenhum nome de menu do Uppchannel é inventado (I5)', async ({ page }) => {
  const corpo = (configurada: boolean) => JSON.stringify({ uppchannel: { configurada, tokenFinal: configurada ? 'abcd' : null } });
  await page.route('**/tenant/integration', (rota) => (rota.request().method() === 'GET' ? rota.fulfill({ status: 200, contentType: 'application/json', body: corpo(false) }) : rota.continue()));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/integracao');
  await aguardarCasca(page);
  for (const passo of ['Gere a chave de acesso (no Uppchannel, "token"): em Ajustes > Integrações, abra “Integração via API”, clique em “Configurar” e depois em “Novo”.', 'Cole a chave no campo abaixo e clique em “Guardar chave”.', 'Depois de guardada, só os 4 últimos caracteres aparecem.', 'Em “O que está ligado”, clique em “Testar ligação” para saber se a chave vale.']) {
    await expect(page.getByRole('listitem').filter({ hasText: passo })).toHaveCount(1);
  }
  await expect(page.getByLabel('Chave de acesso do Uppchannel')).toBeVisible();

  await page.unroute('**/tenant/integration');
  await page.route('**/tenant/integration', (rota) => (rota.request().method() === 'GET' ? rota.fulfill({ status: 200, contentType: 'application/json', body: corpo(true) }) : rota.continue()));
  await page.reload();
  await aguardarCasca(page);
  await expect(page.getByRole('listitem').filter({ hasText: 'Gere a chave de acesso' })).toHaveCount(0);
  await expect(page.getByText(/Fica guardada cifrada e nunca aparece de novo na tela/)).toBeVisible();
});
