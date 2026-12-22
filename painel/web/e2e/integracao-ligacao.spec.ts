// E7.2: o quadro "O que está ligado" e o botão "Testar ligação" da Integração. A empresa é criada só para este arquivo. O teste que funciona passa
// pela API de verdade (canal simulado, nada sai da máquina); recusa, falha e limite são simulados na resposta que chega ao navegador.
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, criarAgenteRascunho, entrarComoEmpresa, garantirEmpresaPublicada, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

test.describe.configure({ mode: 'serial' });

const empresa = { id: randomUUID(), nome: `E2E Ligação ${sufixo()}` };
const CHAVE = 'chave-ficticia-do-teste-wxyz';
let gestor: ClienteApi;

test.beforeAll(async () => {
  const upp = await clienteApi('upp');
  expect((await upp.post('/tenants', { company: empresa.id, nome: empresa.nome })).status).toBe(201);
  expect((await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true })).status).toBe(200);
  gestor = await clienteApiDaEmpresa(empresa.id);
});
test.beforeEach(async ({ context, page }) => {
  await entrarComoEmpresa(context, empresa.id);
  await page.setViewportSize({ width: 1440, height: 900 });
});

const quadro = (page: Page) => page.locator('section.u-card', { has: page.getByRole('heading', { name: 'O que está ligado' }) });
const linha = (page: Page, nome: string) => quadro(page).getByRole('listitem').filter({ hasText: nome });
async function abrir(page: Page) {
  await page.goto('/integracao');
  await aguardarCasca(page);
  await expect(quadro(page)).toBeVisible();
  await expect(quadro(page).getByText('Carregando os agentes publicados')).toHaveCount(0);
}
async function comoLeitor(page: Page) {
  await page.route('**/api/auth/sessao', async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), papel: 'CLIENTE_LEITOR' } });
  });
}
/** Lista falsa de agentes publicados, com a paginação da API; `ligado(i)` diz quais já têm endereço. */
async function comAgentes(page: Page, total: number, ligado: (i: number) => boolean) {
  const todos = Array.from({ length: total }, (_, i) => ({ id: randomUUID(), nome: `Agente ${String(i + 1).padStart(3, '0')}`, estado: 'PUBLICADO', status: 'PUBLICADO', canal: { tipo: 'uppchannel', configurado: ligado(i) } }));
  await page.route(/\/api\/agents\?/, (rota) => {
    const q = new URL(rota.request().url()).searchParams;
    expect(q.get('estado')).toBe('PUBLICADO');
    const [pagina, porPagina] = [Number(q.get('pagina')), Number(q.get('porPagina'))];
    return rota.fulfill({ json: { itens: todos.slice((pagina - 1) * porPagina, pagina * porPagina), total, pagina, porPagina } });
  });
}
async function semProblemas(page: Page) {
  // Só o conteúdo e a janela aberta: o menu é conferido em acessibilidade.spec.ts.
  let axe = new AxeBuilder({ page }).include('main');
  if (await page.getByRole('dialog').count()) axe = axe.include('[role="dialog"]');
  const r = await axe.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'sem rolagem para o lado').toBeLessThanOrEqual(0);
}

test('sem chave e sem agente publicado: diz o que falta e não oferece o teste', async ({ page }) => {
  await abrir(page);
  await expect(quadro(page).getByText('Falta a chave de acesso', { exact: true })).toBeVisible();
  await expect(quadro(page).getByText(/Nenhum agente publicado/)).toBeVisible();
  await expect(quadro(page).getByRole('link', { name: 'Abrir Agentes' })).toHaveAttribute('href', '/agentes');
  await expect(page.getByRole('button', { name: 'Testar ligação' })).toHaveCount(0);
  await semProblemas(page);
});

test('guarda a chave, testa de verdade na demonstração, e o resultado some quando a chave muda', async ({ page }) => {
  await abrir(page);
  await page.getByLabel('Chave de acesso do Uppchannel').fill(CHAVE);
  await page.getByRole('button', { name: 'Guardar chave' }).click();
  await expect(quadro(page).getByText('Chave de acesso guardada', { exact: true })).toBeVisible();
  await expect(page.getByText('A chave guardada termina em wxyz')).toBeVisible();
  const resposta = page.waitForResponse((r) => r.url().endsWith('/tenant/integration/test'));
  await page.getByRole('button', { name: 'Testar ligação' }).click();
  expect(Object.keys(await (await resposta).json()).sort()).toEqual(['mensagem', 'resultado']);
  await expect(quadro(page).getByRole('status').filter({ hasText: 'A ligação funcionou.' })).toBeVisible();
  await page.getByLabel('Nova chave de acesso do Uppchannel').fill(`${CHAVE}-2`);
  await page.getByRole('button', { name: 'Trocar chave' }).click();
  await expect(quadro(page).getByText('A ligação funcionou.')).toHaveCount(0);
});

for (const caso of [
  { nome: 'chave recusada', status: 200, json: { resultado: 'RECUSADA', mensagem: 'O Uppchannel recusou a chave de acesso. Gere outra e guarde aqui.' } },
  { nome: 'Uppchannel fora do ar', status: 200, json: { resultado: 'INDISPONIVEL', mensagem: 'Não foi possível falar com o Uppchannel agora. Tente de novo em instantes.' } },
  { nome: 'testes demais', status: 429, json: { codigo: 'LIMITE_POR_MINUTO', mensagem: 'Você já testou a ligação várias vezes. Aguarde um minuto e tente de novo.' } },
]) {
  test(`testar ligação, ${caso.nome}: a frase aparece como alerta e o botão volta`, async ({ page }) => {
    await page.route('**/api/tenant/integration/test', (rota) => rota.fulfill({ status: caso.status, json: caso.json }));
    await abrir(page);
    await page.getByRole('button', { name: 'Testar ligação' }).click();
    await expect(quadro(page).getByRole('alert')).toContainText(caso.json.mensagem);
    await expect(page.getByRole('button', { name: 'Testar ligação' })).toBeEnabled();
    await semProblemas(page);
  });
}

test('agente publicado sem endereço: o gestor gera ali mesmo, a situação muda e o foco volta ao botão', async ({ page }) => {
  await garantirEmpresaPublicada(gestor);
  const agente = await criarAgenteRascunho(gestor, `E2E ligar ${sufixo()}`);
  const p = await gestor.post(`/agents/${agente.id}/publish`, { nota: 'Publicado pelo teste', revisaoBase: agente.revisaoRascunho });
  expect(p.status, JSON.stringify(p.corpo)).toBeLessThan(300);
  // O rascunho não entra no quadro: só quem está publicado recebe mensagens.
  const rascunho = await criarAgenteRascunho(gestor, `E2E rascunho ${sufixo()}`);
  await abrir(page);
  await expect(linha(page, rascunho.nome)).toHaveCount(0);
  await expect(linha(page, agente.nome).getByText('Falta ligar ao Uppchannel', { exact: true })).toBeVisible();
  await linha(page, agente.nome).getByRole('button', { name: `Gerar endereço de ligação: ${agente.nome}` }).click();
  const janela = page.getByRole('dialog', { name: `Endereço de ligação do agente ${agente.nome}` });
  await janela.getByRole('button', { name: 'Gerar endereço de ligação' }).click();
  await expect(janela.getByText(/\/webhooks\//).first()).toBeVisible();
  await semProblemas(page);
  await janela.getByRole('button', { name: 'Fechar', exact: true }).last().click();
  await expect(linha(page, agente.nome).getByText('Pronto para receber mensagens', { exact: true })).toBeVisible();
  await expect(linha(page, agente.nome).getByRole('button', { name: `Ver endereço: ${agente.nome}` })).toBeFocused();
  expect((await gestor.get(`/agents/${agente.id}`)).corpo.canal.configurado).toBe(true);
});

test('lista longa: os que faltam vêm primeiro, dez por página, mesmo com mais de cem agentes', async ({ page }) => {
  await comAgentes(page, 123, (i) => i !== 119 && i !== 121);
  await abrir(page);
  await expect(quadro(page).getByText('Faltam ligar 2 de 123 agentes publicados.')).toBeVisible();
  const itens = quadro(page).getByRole('listitem');
  await expect(itens).toHaveCount(10);
  await expect(itens.nth(0)).toContainText('Agente 120');
  await expect(itens.nth(1)).toContainText('Agente 122');
  await expect(quadro(page).getByText('Página 1 de 13')).toBeVisible();
  await quadro(page).getByRole('button', { name: 'Próxima página' }).click();
  await expect(itens.first()).toContainText('Agente 009');
});

test('falha ao ler os agentes: a chave continua na tela e dá para tentar de novo', async ({ page }) => {
  await page.route(/\/api\/agents\?/, (rota) => rota.fulfill({ status: 500, json: { codigo: 'ERRO_INTERNO', mensagem: 'falha simulada' } }));
  await abrir(page);
  await expect(quadro(page).getByText('Não foi possível carregar os agentes publicados.')).toBeVisible();
  await expect(quadro(page).getByText('Chave de acesso guardada', { exact: true })).toBeVisible();
  await page.unroute(/\/api\/agents\?/);
  await quadro(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(quadro(page).getByRole('listitem').first()).toBeVisible();
});

test('quem só lê vê a situação, sem nenhum botão nem o campo da chave', async ({ page }) => {
  await comoLeitor(page);
  await comAgentes(page, 2, (i) => i === 0);
  await abrir(page);
  await expect(quadro(page).getByText('Chave de acesso guardada', { exact: true })).toBeVisible();
  await expect(linha(page, 'Agente 001').getByText('Pronto para receber mensagens')).toBeVisible();
  await expect(linha(page, 'Agente 002').getByText('Falta ligar ao Uppchannel')).toBeVisible();
  await expect(quadro(page).getByText('Peça ao gestor da empresa para ligar o que falta.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('main').locator('input')).toHaveCount(0);
  await semProblemas(page);
});

for (const largura of [390, 320]) {
  test(`celular (${largura}px): tudo cabe, com nome comprido, e os botões funcionam`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.route(/\/api\/agents\?/, (rota) => rota.fulfill({ json: { total: 1, pagina: 1, porPagina: 100, itens: [{ id: randomUUID(), nome: 'Atendimentocomumnomebemcompridosemespacos da loja do centro', canal: { tipo: 'uppchannel', configurado: false } }] } }));
    await abrir(page);
    await expect(quadro(page).getByRole('button', { name: /^Gerar endereço de ligação/ })).toBeVisible();
    await semProblemas(page);
    await page.getByRole('button', { name: 'Testar ligação' }).click();
    await expect(quadro(page).getByText('A ligação funcionou.')).toBeVisible();
    if (process.env.E2E_EVIDENCIAS) await page.screenshot({ path: `${process.env.E2E_EVIDENCIAS}/integracao-${largura}.png`, fullPage: true });
  });
}
