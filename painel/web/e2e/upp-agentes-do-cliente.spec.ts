// DEV-361, entrega 10 (lista): a equipe Upp cria, duplica, arquiva e reativa os agentes de um cliente em /upp/empresas/:id/agentes. O editor e o
// histórico entram em outra parte: enquanto não existem, a lista não tem link para eles. Os dois papéis são os de verdade (`entrarComoEquipe`).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, criarAgenteRascunho, entrarComo, entrarComoEquipe, garantirEmpresaPublicada, sufixo, type ClienteApi } from './ajudantes';

const EMPRESA = `/upp/empresas/${COMPANY.alfa}`;
const AGENTES = `${EMPRESA}/agentes`;
const ROTA = `/tenants/${COMPANY.alfa}/agents`;

let cliente: ClienteApi;
let nomeEmpresa: string;

test.beforeAll(async () => {
  cliente = await clienteApi('alfa');
  nomeEmpresa = (await (await clienteApi('upp')).get(`/tenants/${COMPANY.alfa}`)).corpo.nome;
  expect(nomeEmpresa).toBeTruthy();
});
test.afterAll(async () => {
  const sobras = (await cliente.get('/agents?busca=E2E%20Upp%20lista&porPagina=100')).corpo.itens as Array<{ id: string }>;
  for (const a of sobras) await arquivarAgente(cliente, a.id);
});
test.beforeEach(async ({ context, page }) => {
  await entrarComo(context, 'upp');
  await page.setViewportSize({ width: 1440, height: 900 });
});

const cartao = (page: Page, nome: string) => page.getByRole('article').filter({ has: page.getByRole('heading', { name: nome, exact: true }) });
async function acao(page: Page, nome: string, item: string): Promise<void> {
  await page.getByRole('button', { name: `Ações do agente ${nome}`, exact: true }).click();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}
async function buscar(page: Page, nome: string): Promise<void> {
  await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
}

for (const papel of ['MASTER', 'UPP'] as const) {
  test(`${papel}: cria, duplica, arquiva e reativa; nenhuma chamada sai para rota do cliente nem é recusada`, async ({ page, context }) => {
    test.setTimeout(90_000);
    if (papel === 'UPP') await entrarComoEquipe(context);
    const chamadas: string[] = [];
    const recusadas: string[] = [];
    page.on('request', (r) => {
      const caminho = new URL(r.url()).pathname;
      if (caminho.startsWith('/api/')) chamadas.push(caminho.slice(4));
    });
    page.on('response', (r) => {
      if (r.status() === 403) recusadas.push(new URL(r.url()).pathname);
    });

    await page.goto(EMPRESA);
    await aguardarCasca(page);
    await page.getByRole('tab', { name: 'Agentes', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${AGENTES}$`));
    await expect(page).toHaveTitle(`Agentes · ${nomeEmpresa} · Personalizador`);

    const nome = `E2E Upp lista ${papel} ${sufixo()}`;
    await page.getByRole('button', { name: 'Novo agente' }).first().click();
    const criar = page.getByRole('dialog', { name: 'Escolher no catálogo' });
    await expect(criar.getByText(`Escolha um modelo liberado para o cliente ${nomeEmpresa} e dê um nome ao agente.`)).toBeVisible();
    await criar.getByRole('radio', { name: /^Atendimento geral/ }).check({ force: true });
    await criar.getByRole('textbox', { name: /^Nome do agente/ }).fill(nome);
    await criar.getByRole('button', { name: 'Criar agente' }).click();
    await expect(criar).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`${AGENTES}$`));
    await buscar(page, nome);
    await expect(cartao(page, nome)).toBeVisible();
    await expect(cartao(page, nome).getByRole('link')).toHaveCount(0);

    await acao(page, nome, 'Duplicar');
    const copia = `${nome} cópia`;
    const duplicar = page.getByRole('dialog', { name: 'Duplicar agente' });
    await duplicar.getByRole('textbox', { name: /^Nome da cópia/ }).fill(copia);
    await duplicar.getByRole('button', { name: 'Duplicar', exact: true }).click();
    await expect(duplicar).toBeHidden();
    await buscar(page, copia);
    await expect(cartao(page, copia)).toBeVisible();

    await acao(page, copia, 'Arquivar');
    const arquivar = page.getByRole('dialog', { name: `Arquivar o agente ${copia} do cliente ${nomeEmpresa}?` });
    await expect(arquivar.getByText('Este agente não está no ar: nenhuma conversa é afetada. O histórico fica guardado.')).toBeVisible();
    await arquivar.getByRole('button', { name: 'Arquivar agente' }).click();
    await expect(cartao(page, copia)).toHaveCount(0);

    await page.getByRole('tab', { name: 'Arquivados', exact: true }).click();
    await expect(cartao(page, copia)).toBeVisible();
    await acao(page, copia, 'Reativar');
    const reativar = page.getByRole('dialog', { name: `Reativar o agente ${copia} do cliente ${nomeEmpresa}?` });
    await expect(reativar.getByText('Ele volta como rascunho e só atende depois de publicado.')).toBeVisible();
    await reativar.getByRole('button', { name: 'Reativar agente' }).click();
    await expect(cartao(page, copia)).toHaveCount(0);

    expect(chamadas.some((c) => c.startsWith(ROTA))).toBe(true);
    expect(chamadas.filter((c) => /^\/(knowledge-bases|agents|profiles|tenant)(\/|$)/.test(c) || c.startsWith('/tenants/atual'))).toEqual([]);
    expect(recusadas).toEqual([]);
  });
}

test('agente no ar: a confirmação avisa que ele para agora, e reativar avisa que ele volta ao ar', async ({ page }) => {
  await garantirEmpresaPublicada(cliente);
  const nome = `E2E Upp lista no ar ${sufixo()}`;
  const agente = await criarAgenteRascunho(cliente, nome);
  // A situação "no ar" vem da resposta da lista: a tela só lê `versaoPublicada`.
  const versaoPublicada = { numero: 4, publicadaEm: new Date().toISOString() };
  await page.route(new RegExp(`/api${ROTA}(\\?|$)`), async (rota) => {
    const r = await rota.fetch();
    const corpo = await r.json();
    await rota.fulfill({ response: r, json: { ...corpo, itens: corpo.itens.map((i: { id: string; estado: string }) => (i.id === agente.id ? { ...i, versaoPublicada, estado: i.estado === 'ARQUIVADO' ? 'ARQUIVADO' : 'PUBLICADO' } : i)) } });
  });
  await page.goto(AGENTES);
  await aguardarCasca(page);
  await buscar(page, nome);
  await acao(page, nome, 'Arquivar');
  const arquivar = page.getByRole('dialog', { name: `Arquivar o agente ${nome} do cliente ${nomeEmpresa}?` });
  await expect(arquivar).toContainText('Este agente está no ar. Ele para de responder agora, inclusive nas conversas em andamento.');
  await arquivar.getByRole('button', { name: 'Arquivar agente' }).click();
  await expect(cartao(page, nome)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Arquivados', exact: true }).click();
  await acao(page, nome, 'Reativar');
  await expect(page.getByRole('dialog', { name: `Reativar o agente ${nome} do cliente ${nomeEmpresa}?` })).toContainText('Ele volta ao ar agora, com a versão 4.');
});

test('acesso da empresa desligado: avisa, e criar, duplicar e reativar ficam desligados; arquivar continua', async ({ page }) => {
  const nome = `E2E Upp lista sem acesso ${sufixo()}`;
  await criarAgenteRascunho(cliente, nome);
  await page.route(new RegExp(`/api/tenants/${COMPANY.alfa}$`), async (rota) => {
    const r = await rota.fetch();
    await rota.fulfill({ response: r, json: { ...(await r.json()), acessoHabilitado: false } });
  });
  await page.goto(AGENTES);
  await aguardarCasca(page);
  await expect(page.getByText('O acesso desta empresa está desligado. Enquanto estiver assim, não dá para criar, duplicar nem reativar agentes.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Novo agente' }).first()).toBeDisabled();
  await buscar(page, nome);
  await page.getByRole('button', { name: `Ações do agente ${nome}`, exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Duplicar' })).toBeDisabled();
  await expect(page.getByRole('menuitem', { name: 'Arquivar' })).toBeEnabled();
});

test('catálogo vazio: a mensagem diz o nome do cliente e onde liberar', async ({ page }) => {
  await page.route(new RegExp(`/api/tenants/${COMPANY.alfa}/profiles$`), (rota) => rota.fulfill({ json: { itens: [] } }));
  await page.goto(AGENTES);
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Novo agente' }).first().click();
  await expect(page.getByText(`Nenhum modelo está liberado para o cliente ${nomeEmpresa}. Libere em Perfis.`)).toBeVisible();
});
