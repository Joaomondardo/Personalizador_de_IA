// Em quais agentes cada base é usada (DEV-363, E3.2): a seção na tela da base, a quantidade no cartão da lista, os nomes na janela "Arquivar esta
// base?" e o mesmo na área da Upp. Os dados de rascunho e publicada vêm da API nos testes dela; aqui, a mistura das duas é simulada na resposta.
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComo, entrarComoEmpresa, sufixo, type ClienteApi } from './ajudantes';

interface Cenario { api: ClienteApi; empresa: string; perfilId: string }
interface Base { baseId: string; nome: string; itemId: string }

async function novoCenario(): Promise<Cenario> {
  const upp = await clienteApi('upp');
  const empresa = randomUUID();
  expect((await upp.post('/tenants', { company: empresa, nome: `E2E Uso ${sufixo()}` })).status).toBeLessThan(300);
  expect((await upp.patch(`/tenants/${empresa}/acesso`, { acessoHabilitado: true })).status).toBeLessThan(300);
  const api = await clienteApiDaEmpresa(empresa);
  const perfilId = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Suporte').id;
  return { api, empresa, perfilId };
}
async function novaBase({ api }: Cenario, nome: string): Promise<Base> {
  const baseId = (await api.post('/knowledge-bases', { nome, tipo: 'FAQ', descricao: '' })).corpo.id as string;
  const itemId = (await api.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: 'Qual é o prazo?', resposta: '5 dias.' })).corpo.item.id as string;
  await expect.poll(async () => (await api.get(`/knowledge-bases/${baseId}`)).corpo.itensProntos, { timeout: 20_000 }).toBe(1);
  return { baseId, nome, itemId };
}
async function novoAgente({ api, perfilId }: Cenario, nome: string, bases: Base[] = []): Promise<string> {
  const id = (await api.post('/agents', { perfilId, nome })).corpo.id as string;
  if (bases.length > 0) {
    const revisaoBase = (await api.get(`/agents/${id}`)).corpo.revisaoRascunho;
    expect((await api.put(`/agents/${id}/knowledge`, { vinculos: bases.map((b) => ({ baseId: b.baseId })), revisaoBase })).status).toBe(200);
  }
  return id;
}
const abrir = async (page: Page, caminho: string) => {
  await page.goto(caminho);
  await aguardarCasca(page);
};
const secao = (page: Page) => page.getByRole('region', { name: 'Agentes que usam esta base' });
const cartao = (page: Page, nome: string) => page.getByRole('article').filter({ has: page.getByRole('link', { name: nome, exact: true }) });
const ROTA_USO = /\/api\/(tenants\/[^/]+\/)?knowledge-bases\/[0-9a-f-]{36}\/uso$/;
const ROTA_CONTAGEM = /\/api\/(tenants\/[^/]+\/)?knowledge-bases\/uso\/agentes$/;

test('seção da base: nenhum agente, um, vários, revisão antiga, agente arquivado e link para o editor', async ({ page, context }) => {
  test.setTimeout(90_000);
  const c = await novoCenario();
  const base = await novaBase(c, 'Prazos');
  await entrarComoEmpresa(context, c.empresa);
  await abrir(page, `/bases/${base.baseId}`);
  await expect(secao(page).getByText('Nenhum agente usa esta base ainda.')).toBeVisible();

  const lia = await novoAgente(c, 'Lia', [base]);
  await page.reload();
  await expect(secao(page).getByRole('listitem')).toHaveText([/^Lia: revisão 1, só no rascunho$/]);

  const bia = await novoAgente(c, 'Bia', [base]);
  await novoAgente(c, 'Ana sem base');
  await page.reload();
  await expect(secao(page).getByRole('listitem')).toHaveCount(2);
  await expect(secao(page).getByText('Revisão antiga')).toHaveCount(0);

  // A base muda nesta tela: a seção se atualiza sem recarregar a página.
  await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
  await modal.getByRole('textbox', { name: /^Pergunta/ }).fill('Entregam sábado?');
  await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Sim.');
  await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(modal).toBeHidden();
  await expect(secao(page).getByText('Revisão antiga')).toHaveCount(2);
  await expect(secao(page).getByText('A revisão atual é a 2. Para um agente passar a usá-la, abra o agente, escolha essa revisão em Conhecimento e publique.')).toBeVisible();

  // Agente arquivado sai da lista; o nome leva ao editor, também pelo teclado.
  expect((await c.api.post(`/agents/${bia}/archive`, {})).status).toBeLessThan(300);
  await page.reload();
  await expect(secao(page).getByRole('listitem')).toHaveCount(1);
  await secao(page).getByRole('link', { name: 'Lia', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/agentes/${lia}$`));
});

test('seção da base: rascunho e publicada em revisões diferentes, carregando, erro com "Tentar de novo", celular e leitor de tela', async ({ page, context }) => {
  const c = await novoCenario();
  const base = await novaBase(c, 'Prazos');
  await entrarComoEmpresa(context, c.empresa);
  await page.setViewportSize({ width: 390, height: 844 });
  let falhar = true;
  let soltar = () => {};
  const espera = new Promise<void>((r) => { soltar = r; });
  const rev = (numero: number) => ({ id: randomUUID(), numero });
  const agente = (nome: string, fixada: number | null, publicadaNaRevisao: number | null, desatualizado: boolean) => ({
    agenteId: randomUUID(), nome, revisaoFixada: fixada === null ? null : rev(fixada), publicada: publicadaNaRevisao !== null, publicadaNaRevisao, desatualizado,
  });
  await page.route(ROTA_USO, async (r) => {
    await espera;
    if (falhar) return r.fulfill({ status: 500, json: { codigo: 'ERRO_INTERNO', mensagem: 'x' } });
    return r.fulfill({ json: { baseId: base.baseId, revisaoAtual: rev(3), agentes: [
      agente('Em dia', 3, 3, false),
      agente('Falta publicar', 3, 2, false),
      agente('Atrasado', 1, 1, true),
      agente('Só publicada', null, 3, false),
      agente('Atendimento de nome bem comprido para caber em uma linha só no celular', 2, null, true),
    ] } });
  });
  await abrir(page, `/bases/${base.baseId}`);
  await expect(secao(page).getByText('Conferindo quais agentes usam esta base...')).toBeVisible();
  soltar();
  await expect(secao(page).getByText('Não foi possível conferir quais agentes usam esta base.')).toBeVisible();
  await expect(secao(page).getByText('Nenhum agente')).toHaveCount(0);
  falhar = false;
  await secao(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(secao(page).getByRole('listitem')).toHaveText([
    'Em dia: revisão 3, publicada',
    /^Falta publicar: revisão 2 publicada, revisão 3 no rascunho\s*Revisão antiga$/,
    /^Atrasado: revisão 1, publicada\s*Revisão antiga$/,
    'Só publicada: revisão 3 publicada, sem a base no rascunho',
    /^Atendimento .* revisão 2, só no rascunho\s*Revisão antiga$/,
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map((v) => v.id)).toEqual([]);
});

test('leitor do cliente vê a seção, sem a orientação de quem edita; base arquivada diz o que acontece com quem está publicado', async ({ page, context }) => {
  const c = await novoCenario();
  const base = await novaBase(c, 'Prazos');
  await novoAgente(c, 'Lia', [base]);
  expect((await c.api.post(`/knowledge-bases/${base.baseId}/items/faq`, { pergunta: 'Entregam sábado?', resposta: 'Sim.' })).status).toBeLessThan(300);
  await entrarComoEmpresa(context, c.empresa);
  await page.route(/\/api\/auth\/sessao$/, async (r) => {
    const resposta = await r.fetch();
    await r.fulfill({ response: resposta, json: { ...(await resposta.json()), papel: 'CLIENTE_LEITOR' } });
  });
  await abrir(page, `/bases/${base.baseId}`);
  await expect(secao(page).getByRole('link', { name: 'Lia', exact: true })).toBeVisible();
  await expect(secao(page).getByText('Revisão antiga')).toBeVisible();
  await expect(secao(page).getByText('Para um agente passar a usá-la')).toHaveCount(0);
  await page.unroute(/\/api\/auth\/sessao$/);

  expect((await c.api.post(`/knowledge-bases/${base.baseId}/archive`, {})).status).toBeLessThan(300);
  await page.route(ROTA_USO, async (r) => {
    const resposta = await r.fetch();
    const corpo = await resposta.json();
    corpo.agentes = corpo.agentes.map((a: object) => ({ ...a, publicada: true, publicadaNaRevisao: 1 }));
    await r.fulfill({ response: resposta, json: corpo });
  });
  await abrir(page, `/bases/${base.baseId}`);
  await expect(secao(page).getByRole('listitem')).toContainText(['Lia: revisão 1, publicada']);
  await expect(secao(page).getByText('Agente já publicado com esta base continua respondendo com ela, mesmo arquivada.')).toBeVisible();
  await expect(secao(page).getByText('Para um agente passar a usá-la')).toHaveCount(0);
});

test('lista de bases: a quantidade no cartão vem de uma leitura só, bate com a seção e some se a leitura falhar', async ({ page, context }) => {
  test.setTimeout(90_000);
  const c = await novoCenario();
  const prazos = await novaBase(c, 'Prazos');
  const trocas = await novaBase(c, 'Trocas');
  await novaBase(c, 'Sem uso');
  await novoAgente(c, 'Lia', [prazos, trocas]);
  await novoAgente(c, 'Bia', [prazos]);
  await entrarComoEmpresa(context, c.empresa);
  const leituras: string[] = [];
  page.on('request', (r) => { if (/\/uso(\/agentes)?$/.test(new URL(r.url()).pathname)) leituras.push(new URL(r.url()).pathname); });
  await abrir(page, '/bases');
  await expect(cartao(page, 'Prazos').getByText('Usada por 2 agentes')).toBeVisible();
  await expect(cartao(page, 'Trocas').getByText('Usada por 1 agente', { exact: true })).toBeVisible();
  await expect(cartao(page, 'Sem uso').getByText('Nenhum agente usa')).toBeVisible();
  await page.getByRole('searchbox').fill('Prazos');
  await expect(cartao(page, 'Trocas')).toHaveCount(0);
  expect(leituras).toEqual(['/api/knowledge-bases/uso/agentes']);
  await cartao(page, 'Prazos').getByRole('link').click();
  await expect(secao(page).getByRole('listitem')).toHaveCount(2);

  await page.route(ROTA_CONTAGEM, (r) => r.fulfill({ status: 500, json: { codigo: 'ERRO_INTERNO', mensagem: 'x' } }));
  const falhou = page.waitForResponse(ROTA_CONTAGEM);
  await abrir(page, '/bases');
  await falhou;
  await expect(cartao(page, 'Prazos')).toBeVisible();
  await expect(page.getByText(/Usada por|Nenhum agente usa/)).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('arquivar a base: a janela diz os nomes e a consequência; sem a leitura, avisa e ainda deixa arquivar', async ({ page, context }) => {
  test.setTimeout(90_000);
  const c = await novoCenario();
  const base = await novaBase(c, 'Prazos');
  await entrarComoEmpresa(context, c.empresa);
  await abrir(page, `/bases/${base.baseId}`);
  const janela = page.getByRole('dialog', { name: 'Arquivar esta base?' });
  await page.getByRole('button', { name: 'Arquivar base' }).click();
  await expect(janela.getByText('Nenhum agente usa esta base.')).toBeVisible();
  await janela.getByRole('button', { name: 'Cancelar' }).click();

  // Vinculado depois de a tela abrir: a janela lê de novo.
  await novoAgente(c, 'Lia', [base]);
  await page.getByRole('button', { name: 'Arquivar base' }).click();
  await expect(janela.getByText('1 agente usa esta base:')).toBeVisible();
  await expect(janela.getByRole('listitem')).toHaveText(['Lia: revisão 1, só no rascunho']);
  await expect(janela.getByRole('link')).toHaveCount(0);
  await expect(janela.locator('strong')).toHaveText('Agentes que usam esta base deixam de poder publicar com ela');
  await expect(janela.getByText('Nada muda sozinho')).toHaveCount(0);
  await expect(janela.getByText('mesmo arquivada')).toHaveCount(0);
  await janela.getByRole('button', { name: 'Cancelar' }).click();

  await page.route(ROTA_USO, async (r) => {
    const resposta = await r.fetch();
    const corpo = await resposta.json();
    corpo.agentes = [...corpo.agentes, { ...corpo.agentes[0], agenteId: randomUUID(), nome: 'Bia', publicada: true, publicadaNaRevisao: 1 }];
    await r.fulfill({ response: resposta, json: corpo });
  });
  await page.getByRole('button', { name: 'Arquivar base' }).click();
  await expect(janela.getByText('2 agentes usam esta base:')).toBeVisible();
  await expect(janela.getByText('Agente já publicado com esta base continua respondendo com ela, mesmo arquivada.')).toBeVisible();
  await janela.getByRole('button', { name: 'Cancelar' }).click();
  await page.unroute(ROTA_USO);

  await page.route(ROTA_USO, (r) => r.fulfill({ status: 500, json: { codigo: 'ERRO_INTERNO', mensagem: 'x' } }));
  await page.getByRole('button', { name: 'Arquivar base' }).click();
  await expect(janela.getByText('Não foi possível conferir quais agentes usam esta base. Você ainda pode arquivá-la.')).toBeVisible();
  await janela.getByRole('button', { name: 'Arquivar base' }).click();
  await expect(janela).toBeHidden();
  await expect(page.getByText('Esta base está arquivada')).toBeVisible();
});

test('Upp na área do cliente: quantidade, seção, prévia nas janelas e aviso ao arquivar, com o link dentro daquele cliente', async ({ page, context }) => {
  test.setTimeout(90_000);
  const c = await novoCenario();
  const base = await novaBase(c, 'Prazos');
  const lia = await novoAgente(c, 'Lia', [base]);
  await entrarComo(context, 'upp');
  const area = `/upp/empresas/${c.empresa}`;
  const doCliente: string[] = [];
  page.on('request', (r) => { if (new URL(r.url()).pathname.startsWith('/api/knowledge-bases')) doCliente.push(r.url()); });
  await abrir(page, `${area}/bases`);
  await expect(cartao(page, 'Prazos').getByText('Usada por 1 agente', { exact: true })).toBeVisible();
  await cartao(page, 'Prazos').getByRole('link').click();
  await expect(secao(page).getByRole('listitem')).toHaveText(['Lia: revisão 1, só no rascunho']);

  await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
  await expect(modal.getByText('Esta base é usada por 1 agente. Ele continua na revisão que escolheu até você trocar. Nada muda sozinho.')).toBeVisible();
  await expect(modal.getByRole('link')).toHaveCount(0);
  await modal.getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('button', { name: 'Arquivar base' }).click();
  const janela = page.getByRole('dialog', { name: /^Arquivar a base Prazos do cliente/ });
  await expect(janela.getByRole('listitem')).toHaveText(['Lia: revisão 1, só no rascunho']);
  await janela.getByRole('button', { name: 'Cancelar' }).click();

  await secao(page).getByRole('link', { name: 'Lia', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${area}/agentes/${lia}$`));
  expect(doCliente).toEqual([]);
});
