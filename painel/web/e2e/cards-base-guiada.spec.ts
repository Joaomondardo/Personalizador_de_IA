// Criação da base guiada pelo agente (DEV-363, E3.1): os dois botões do card funcionam sem base vinculada, a base criada entra no agente quando
// o primeiro conteúdo fica pronto, a volta pelo card reaproveita a base, e o card mostra o que está processando ou com erro.
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComo, entrarComoEmpresa, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

const INTRO = 'Este agente ainda não tem uma base em uso. Ao adicionar a primeira resposta ou o primeiro conteúdo, criamos uma para ele.';
const PDF_QUEBRADO = { name: 'tabela.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nconteúdo que não é um PDF de verdade') };

interface Cenario { api: ClienteApi; empresa: string; nomeEmpresa: string; agenteId: string }

async function novoCenario(): Promise<Cenario> {
  const upp = await clienteApi('upp');
  const empresa = randomUUID();
  const nomeEmpresa = `E2E Base guiada ${sufixo()}`;
  expect((await upp.post('/tenants', { company: empresa, nome: nomeEmpresa })).status).toBeLessThan(300);
  expect((await upp.patch(`/tenants/${empresa}/acesso`, { acessoHabilitado: true })).status).toBeLessThan(300);
  const api = await clienteApiDaEmpresa(empresa);
  const suporte = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Suporte');
  const agenteId = (await api.post('/agents', { perfilId: suporte.id, nome: 'E2E Guiado' })).corpo.id as string;
  return { api, empresa, nomeEmpresa, agenteId };
}
const abrirConhecimento = async (page: Page, caminho: string) => {
  await page.goto(caminho);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Conhecimento');
};
const card = (page: Page, indice = 0) => page.locator('[id^="card-base-"]').filter({ hasText: 'Obrigatório' }).nth(indice);
const vinculosDe = async (c: Cenario) => (await c.api.get(`/agents/${c.agenteId}`)).corpo.conhecimento.vinculos as Array<{ baseId: string; situacao: string }>;
const basesDe = async (c: Cenario, arquivadas = false) => (await c.api.get(`/knowledge-bases${arquivadas ? '?arquivadas=true' : ''}`)).corpo as Array<{ id: string; nome: string; arquivada: boolean }>;
const adicionarConteudo = (page: Page, indice = 0) => card(page, indice).getByRole('button', { name: /^Adicionar conteúdo/ });

async function preencherPergunta(page: Page, pergunta: string) {
  const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
  await modal.getByRole('textbox', { name: /^Pergunta/ }).fill(pergunta);
  await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Resposta de teste.');
  await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
  return modal;
}
async function enviarPdfQuebrado(page: Page) {
  await page.getByRole('button', { name: 'Enviar documento' }).click();
  const doc = page.getByRole('dialog', { name: 'Enviar documento' });
  await doc.locator('input[type=file]').setInputFiles(PDF_QUEBRADO);
  await doc.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(doc).toBeHidden();
  await expect(page.getByRole('row').filter({ hasText: 'tabela' }).getByText('Com erro')).toBeVisible({ timeout: 30_000 });
}

test('sem base: "Adicionar conteúdo" cria uma só base, a volta reaproveita e ela entra no agente com o primeiro item pronto', async ({ page, context }) => {
  test.setTimeout(120_000);
  const c = await novoCenario();
  await entrarComoEmpresa(context, c.empresa);
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  await expect(page.getByText(INTRO)).toBeVisible();
  await expect(page.getByText('Vincule uma base abaixo')).toHaveCount(0);

  // Clique duplo: uma base só. Ela abre com o card em foco e ainda não está no agente.
  await adicionarConteudo(page).dblclick();
  await expect(page).toHaveURL(/\/bases\/[0-9a-f-]{36}\?agente=[0-9a-f-]{36}&card=/);
  await expect(page.getByText(/^Conteúdo para o card "/)).toBeVisible();
  await expect(page.getByText('Esta base entra no agente assim que o primeiro conteúdo ficar pronto.')).toBeVisible();
  const criadas = await basesDe(c);
  expect(criadas.map((b) => b.nome)).toEqual([`Informações de ${c.nomeEmpresa}`]);
  expect(await vinculosDe(c)).toEqual([]);

  // Sair antes de adicionar e voltar pelo card, pelo teclado: a mesma base.
  await page.getByRole('link', { name: 'Voltar para o agente' }).click();
  await irParaEtapa(page, 'Conhecimento');
  await expect(page.getByText(`A base "${criadas[0]!.nome}" entra neste agente assim que o primeiro conteúdo dela ficar pronto.`)).toBeVisible();
  await adicionarConteudo(page, 1).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/bases/${criadas[0]!.id}\\?agente=`));
  expect(await basesDe(c)).toHaveLength(1);

  // Um PDF com erro não basta para vincular.
  await enviarPdfQuebrado(page);
  await page.waitForTimeout(1000);
  expect(await vinculosDe(c)).toEqual([]);

  // O primeiro item pronto vincula, sem clique. O PDF com erro aparece no card ao lado do conteúdo pronto.
  await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).first().click();
  await expect(await preencherPergunta(page, 'Como abro um chamado?')).toBeHidden();
  await expect(page.getByText('Esta base já está no agente E2E Guiado.')).toBeVisible({ timeout: 15_000 });
  expect(await vinculosDe(c)).toMatchObject([{ baseId: criadas[0]!.id, situacao: 'OK' }]);
  await page.getByRole('link', { name: 'Voltar para o agente' }).click();
  await irParaEtapa(page, 'Conhecimento');
  await expect(card(page, 1).getByText('Com conteúdo')).toBeVisible();
  await expect(card(page, 1).getByText(`1 item deste card deu erro na base "${criadas[0]!.nome}".`)).toBeVisible();
  await card(page, 1).getByRole('link', { name: /^Abrir base/ }).click();
  await expect(page).toHaveURL(new RegExp(`/bases/${criadas[0]!.id}\\?agente=.+&card=`));
});

test('voltar ao agente enquanto o conteúdo processa: a base entra sozinha, e removê-la depois não a traz de volta', async ({ page, context }) => {
  test.setTimeout(90_000);
  const c = await novoCenario();
  await entrarComoEmpresa(context, c.empresa);
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  await adicionarConteudo(page).click();
  await expect(page.getByText(/^Conteúdo para o card "/)).toBeVisible();
  const baseId = (await basesDe(c))[0]!.id;
  await page.getByRole('link', { name: 'Voltar para o agente' }).click();
  await irParaEtapa(page, 'Conhecimento');
  await expect(page.getByText(/entra neste agente assim que o primeiro conteúdo dela ficar pronto/)).toBeVisible();
  // O conteúdo chega por outra aba enquanto o editor está aberto.
  expect((await c.api.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: 'De outra aba?', resposta: 'Sim.' })).status).toBe(202);
  await expect(page.getByRole('button', { name: /^Remover a base/ })).toBeVisible({ timeout: 20_000 });
  expect(await vinculosDe(c)).toMatchObject([{ baseId, situacao: 'OK' }]);

  await page.getByRole('button', { name: /^Remover a base/ }).click();
  await expect(page.getByText('Nenhuma base vinculada')).toBeVisible();
  await page.goto(`/bases/${baseId}?agente=${c.agenteId}&card=x`);
  await expect(page.getByText('De outra aba?')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await vinculosDe(c)).toEqual([]);
});

test('"Adicionar resposta" usa a base que já esperava conteúdo, sem criar outra', async ({ page, context }) => {
  const c = await novoCenario();
  await entrarComoEmpresa(context, c.empresa);
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  await adicionarConteudo(page).click();
  await expect(page.getByText(/^Conteúdo para o card "/)).toBeVisible();
  await page.getByRole('link', { name: 'Voltar para o agente' }).click();
  await irParaEtapa(page, 'Conhecimento');
  await card(page).getByRole('button', { name: /^Adicionar resposta/ }).click();
  await expect(await preencherPergunta(page, 'Qual é o prazo?')).toBeHidden();
  await expect(card(page).getByText('Com conteúdo')).toBeVisible({ timeout: 15_000 });
  const bases = await basesDe(c, true);
  expect(bases).toHaveLength(1);
  expect(await vinculosDe(c)).toMatchObject([{ baseId: bases[0]!.id }]);
});

test('falha ao criar ou ao vincular: o erro aparece e nenhuma base fica sobrando', async ({ page, context }) => {
  const c = await novoCenario();
  await entrarComoEmpresa(context, c.empresa);
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  const falha = { status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERRO_INTERNO', mensagem: 'Algo deu errado.' }) };
  const criar = /\/knowledge-bases$/;
  await page.route(criar, (r) => (r.request().method() === 'POST' ? r.fulfill(falha) : r.fallback()));
  await adicionarConteudo(page).click();
  await expect(page.getByRole('region', { name: 'O que o agente precisa saber' }).getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/agentes/${c.agenteId}`));
  expect(await basesDe(c, true)).toEqual([]);
  await expect(adicionarConteudo(page)).toBeEnabled();
  await page.unroute(criar);

  await page.route(/\/agents\/[^/]+\/knowledge$/, (r) => r.fulfill(falha));
  await card(page).getByRole('button', { name: /^Adicionar resposta/ }).click();
  const modal = await preencherPergunta(page, 'Vai falhar?');
  await expect(modal.getByRole('alert')).toBeVisible();
  expect((await basesDe(c, true)).every((b) => b.arquivada)).toBe(true);
  expect(await vinculosDe(c)).toEqual([]);
});

test('o card mostra "Processando" e "Erro no conteúdo" quando não há item pronto', async ({ page, context }) => {
  const c = await novoCenario();
  await entrarComoEmpresa(context, c.empresa);
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  await card(page).getByRole('button', { name: /^Adicionar resposta/ }).click();
  await expect(await preencherPergunta(page, 'Primeira?')).toBeHidden();
  await expect(card(page).getByText('Com conteúdo')).toBeVisible({ timeout: 15_000 });
  const baseId = (await vinculosDe(c))[0]!.baseId;

  // PDF com erro, pela tela da base: continua pedindo "Usar a revisão"; depois dela, o outro card mostra o erro e não conta para publicar.
  await card(page, 1).getByRole('link', { name: /^Adicionar conteúdo/ }).click();
  await enviarPdfQuebrado(page);
  await page.getByRole('link', { name: 'Voltar para o agente' }).click();
  await irParaEtapa(page, 'Conhecimento');
  await expect(card(page, 1).getByText('Falta preencher')).toBeVisible();
  await page.getByRole('button', { name: /^Usar a revisão/ }).click();
  await expect(card(page, 1).getByText('Erro no conteúdo')).toBeVisible();
  await expect(card(page, 1).getByRole('link', { name: /^Abrir base/ })).toHaveAttribute('href', new RegExp(`/bases/${baseId}\\?agente=.+&card=`));
  await expect(page.getByText('1 de 2 cards obrigatórios com conteúdo.')).toBeVisible();

  // "Processando" dura pouco na demonstração: a resposta da API é segurada nesse estado e depois solta. A tela muda sozinha.
  let processando = true;
  const detalhe = new RegExp(`/agents/${c.agenteId}$`);
  await page.route(detalhe, async (r) => {
    if (!processando || r.request().method() !== 'GET') return r.fallback();
    const resposta = await r.fetch();
    const corpo = await resposta.json();
    corpo.conhecimento.cards = corpo.conhecimento.cards.map((x: object, i: number) => (i === 0 ? { ...x, preenchido: false, itensProcessando: 1, itensComErro: [] } : x));
    await r.fulfill({ response: resposta, json: corpo });
  });
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  const primeiro = page.locator('[id^="card-base-"]').first();
  await expect(primeiro.getByText('Processando', { exact: true })).toBeVisible();
  processando = false;
  await c.api.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: 'Outro item?', resposta: 'Sim.' });
  await expect(primeiro.getByText('Processando', { exact: true })).toHaveCount(0, { timeout: 15_000 });
});

test('quem não pode vincular ou editar não vê a frase nem os botões sem base', async ({ page, context }) => {
  const c = await novoCenario();
  await entrarComoEmpresa(context, c.empresa);
  const detalhe = new RegExp(`/agents/${c.agenteId}$`);
  // Perfil em que as bases são só de leitura para o cliente.
  await page.route(detalhe, async (r) => {
    const resposta = await r.fetch();
    const corpo = await resposta.json();
    corpo.conhecimento.permissao = 'leitura';
    await r.fulfill({ response: resposta, json: corpo });
  });
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  await expect(card(page)).toBeVisible();
  await expect(page.getByText(INTRO)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Adicionar (resposta|conteúdo)/ })).toHaveCount(0);
  await page.unroute(detalhe);

  expect((await c.api.post(`/agents/${c.agenteId}/archive`, {})).status).toBeLessThan(300);
  await abrirConhecimento(page, `/agentes/${c.agenteId}`);
  await expect(card(page)).toBeVisible();
  await expect(page.getByText(INTRO)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Adicionar (resposta|conteúdo)/ })).toHaveCount(0);
});

test('Upp em atendimento: cria e abre a base na área do cliente, vincula com o item pronto e adota a revisão da resposta', async ({ page, context }) => {
  test.setTimeout(120_000);
  const c = await novoCenario();
  await entrarComo(context, 'upp');
  const area = `/upp/empresas/${c.empresa}`;
  await abrirConhecimento(page, `${area}/agentes/${c.agenteId}`);
  await expect(page.getByText(INTRO)).toBeVisible();
  await adicionarConteudo(page).click();
  await expect(page).toHaveURL(new RegExp(`${area}/bases/[0-9a-f-]{36}\\?agente=`));
  await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).first().click();
  await expect(await preencherPergunta(page, 'Como abro um chamado?')).toBeHidden();
  await expect(page.getByText('Esta base já está no agente E2E Guiado.')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('link', { name: 'Voltar para o agente' }).click();
  await irParaEtapa(page, 'Conhecimento');
  await expect(card(page).getByText('Com conteúdo')).toBeVisible();

  await card(page, 1).getByRole('button', { name: /^Adicionar resposta/ }).click();
  await expect(await preencherPergunta(page, 'Qual é o prazo?')).toBeHidden();
  await expect(card(page, 1).getByText('Com conteúdo')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('button', { name: /^Usar a revisão/ })).toHaveCount(0);
  expect(await vinculosDe(c)).toMatchObject([{ situacao: 'OK' }]);
});
