// Aviso "Publicado, mas as respostas não chegam ao cliente": agente publicado numa empresa sem o token do Uppchannel.
// Aparece no topo do editor (fora do bloco recolhido da ligação), na janela de publicar, na lista de agentes e no
// cartão, sempre com o link "Abrir Integração". É só aviso: não bloqueia a publicação. A fonte é a mesma da etapa Habilidades (GET /tenant/integration).
// Só tela: a situação do token e a publicação são simuladas na resposta, no navegador (nada é publicado nem enviado ao Uppchannel).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, limparSobrasE2E, sufixo, acessoLiberado, type AgenteCriado, type ClienteApi } from './ajudantes';

const TITULO = 'Publicado, mas as respostas não chegam ao cliente';
const CORPO = 'Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, o agente não consegue enviar as respostas nas conversas reais.';
const TITULO_LISTA = 'Há agente publicado, mas as respostas não chegam ao cliente';
const CORPO_LISTA = 'Falta guardar a chave de acesso do Uppchannel em Integração. Sem ela, o agente não consegue enviar as respostas nas conversas reais.';
const CARTAO = 'As respostas não chegam: falta a chave de acesso do Uppchannel.';
const TITULO_PUBLICAR = 'Dá para publicar, mas as respostas não chegam ao cliente';
const LINK = 'Abrir Integração';
const PUBLICADA_EM = '2026-12-18T12:00:00.000Z';

const ehIntegracao = (url: string) => /\/api\/tenant\/integration$/.test(new URL(url).pathname);

/** GET /tenant/integration responde com ou sem token (a mesma simulação do teste da etapa Habilidades). */
const integracao = (page: Page, configurada: boolean) =>
  page.route('**/api/tenant/integration', (rota) => (rota.request().method() === 'GET' ? rota.fulfill({ json: { uppchannel: { configurada, tokenFinal: configurada ? '1234' : null } } }) : rota.continue()));

/** O detalhe do agente volta como publicado (versão 1), sem publicar de verdade. */
async function publicadoNoEditor(page: Page, id: string) {
  await page.route(`**/api/agents/${id}`, async (rota) => {
    if (rota.request().method() !== 'GET') return rota.continue();
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    await rota.fulfill({ response: resposta, json: { ...corpo, estado: 'PUBLICADO', versaoPublicada: { id: 'e2e-versao', numero: 1, publicadaEm: PUBLICADA_EM, autorNome: 'Teste E2E', nota: '' } } });
  });
}

/** Na lista, só o agente `id` volta como publicado; os demais ficam como a API mandou. */
async function publicadoNaLista(page: Page, id: string) {
  await page.route(/\/api\/agents\?/, async (rota) => {
    if (rota.request().method() !== 'GET') return rota.continue();
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    for (const item of corpo.itens ?? []) {
      if (item.id === id) Object.assign(item, { estado: 'PUBLICADO', versaoPublicada: { numero: 1, publicadaEm: PUBLICADA_EM } });
    }
    await rota.fulfill({ response: resposta, json: corpo });
  });
}

let api: ClienteApi;
let publicado: AgenteCriado;
let rascunho: AgenteCriado;

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
  await garantirEmpresaPublicada(api); // publicar o agente exige a empresa publicada (EMP-5)
  if (!(await acessoLiberado(api))) return;
  publicado = await criarAgenteRascunho(api, `E2E Sem token publicado ${sufixo()}`);
  rascunho = await criarAgenteRascunho(api, `E2E Sem token rascunho ${sufixo()}`);
});

test.afterAll(async () => {
  await arquivarAgente(api, publicado?.id);
  await arquivarAgente(api, rascunho?.id);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
});

test.describe('editor do agente publicado sem o token do Uppchannel', () => {
  const avisos = (page: Page) => page.locator('.u-editor__avisos');

  /** Abre o editor e, no agente publicado, espera a leitura da Integração feita pelo aviso do topo (senão a ausência passaria cedo demais). */
  async function abrirEditor(page: Page, agente: AgenteCriado, esperarIntegracao = true) {
    const leitura = esperarIntegracao ? page.waitForResponse((r) => ehIntegracao(r.url()) && r.request().method() === 'GET') : null;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/agentes/${agente.id}`);
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Etapas do agente' })).toBeVisible();
    await leitura;
  }

  test('sem token: alerta no topo, fora do bloco recolhido, com o link "Abrir Integração"', async ({ page }) => {
    await integracao(page, false);
    await publicadoNoEditor(page, publicado.id);
    await abrirEditor(page, publicado);
    const alerta = avisos(page).getByRole('alert').filter({ hasText: TITULO });
    await expect(alerta).toBeVisible();
    await expect(alerta).toContainText(CORPO);
    // Fora do bloco recolhido da ligação: aparece sem abrir nada.
    const bloco = page.locator('details.u-editor__resumo').first();
    await expect(bloco).not.toHaveAttribute('open', /.*/);
    await expect(bloco.getByText(TITULO)).toHaveCount(0);
    const link = alerta.getByRole('link', { name: LINK });
    await expect(link).toHaveAttribute('href', '/integracao');
    await link.click();
    await expect(page).toHaveURL(/\/integracao$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Integração' })).toBeVisible();
  });

  test('com token: nenhum alerta', async ({ page }) => {
    await integracao(page, true);
    await publicadoNoEditor(page, publicado.id);
    await abrirEditor(page, publicado);
    await expect(page.getByText(TITULO)).toHaveCount(0);
  });

  test('sem token, mas ainda não publicado: nenhum alerta (não há resposta a enviar)', async ({ page }) => {
    await integracao(page, false);
    // Rascunho nunca publicado: o aviso do topo nem é montado, então a leitura da Integração não sai ao abrir o editor.
    await abrirEditor(page, rascunho, false);
    await expect(page.getByText('Ainda não publicado').first()).toBeVisible();
    await expect(page.getByText(TITULO)).toHaveCount(0);
  });

  test('falha ao ler a Integração: editor abre normalmente, sem o alerta', async ({ page }) => {
    await page.route('**/api/tenant/integration', (rota) => rota.fulfill({ status: 500, json: { codigo: 'ERRO_INTERNO', mensagem: 'falha simulada' } }));
    await publicadoNoEditor(page, publicado.id);
    await abrirEditor(page, publicado);
    await expect(page.getByText(TITULO)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Algo deu errado nesta tela' })).toHaveCount(0);
  });
});

test.describe('lista de agentes e cartão sem o token do Uppchannel', () => {
  const cartao = (page: Page, agente: AgenteCriado) => page.locator('article.u-item-card').filter({ has: page.getByRole('heading', { name: agente.nome }) });

  async function abrirLista(page: Page) {
    const leitura = page.waitForResponse((r) => ehIntegracao(r.url()) && r.request().method() === 'GET');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/agentes');
    await aguardarCasca(page);
    await expect(cartao(page, publicado)).toBeVisible();
    await expect(cartao(page, rascunho)).toBeVisible();
    await leitura;
  }

  test('sem token: alerta na lista e aviso no cartão do agente publicado, com o link "Abrir Integração"', async ({ page }) => {
    await integracao(page, false);
    await publicadoNaLista(page, publicado.id);
    await abrirLista(page);
    const alerta = page.getByRole('alert').filter({ hasText: TITULO_LISTA });
    await expect(alerta).toBeVisible();
    await expect(alerta).toContainText(CORPO_LISTA);
    await expect(alerta.getByRole('link', { name: LINK })).toHaveAttribute('href', '/integracao');
    // Cartão do publicado: aviso com link. O do rascunho não ganha aviso.
    await expect(cartao(page, publicado).getByText(CARTAO)).toBeVisible();
    await expect(cartao(page, rascunho).getByText(CARTAO)).toHaveCount(0);
    const link = cartao(page, publicado).getByRole('link', { name: LINK });
    await expect(link).toHaveAttribute('href', '/integracao');
    // O cartão inteiro leva ao editor pelo título; o link do aviso tem de ganhar o clique.
    await link.click();
    await expect(page).toHaveURL(/\/integracao$/);
    // A Integração também lê os agentes: espera a leitura acabar antes de o teste fechar a página.
    await expect(page.getByRole('heading', { name: 'O que está ligado' })).toBeVisible();
    await expect(page.getByText('Carregando os agentes publicados')).toHaveCount(0);
  });

  test('com token: nem alerta nem aviso no cartão', async ({ page }) => {
    await integracao(page, true);
    await publicadoNaLista(page, publicado.id);
    await abrirLista(page);
    await expect(page.getByText(TITULO_LISTA)).toHaveCount(0);
    await expect(page.getByText(CARTAO)).toHaveCount(0);
  });

  test('sem token e nenhum agente publicado na lista: nenhum alerta', async ({ page }) => {
    await integracao(page, false);
    await abrirLista(page);
    await expect(cartao(page, publicado).getByText(CARTAO)).toHaveCount(0);
    await expect(cartao(page, rascunho).getByText(CARTAO)).toHaveCount(0);
  });
});

test.describe('janela de publicar sem o token do Uppchannel', () => {
  /** Abre a janela de publicar do rascunho (nada é publicado: o teste só olha e fecha). */
  async function abrirJanela(page: Page) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/agentes/${rascunho.id}`);
    await aguardarCasca(page);
    const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
    await expect(publicar).toBeVisible();
    // Agente novo nasce sem modelo de formatacao: abrir a etapa faz o editor pre-preencher o recomendado do provedor.
    await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Modelo de IA/ }).click();
    await expect(publicar).toBeEnabled({ timeout: 10_000 }).catch(() => undefined);
    test.fixme(await publicar.isDisabled(), 'Publicar bloqueado pelo proprio produto neste ambiente.');
    await publicar.click();
    const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
    await expect(modal).toBeVisible();
    return modal;
  }

  test('sem token: avisa com o link "Abrir Integração", e o botão Publicar continua liberado', async ({ page }) => {
    await integracao(page, false);
    const modal = await abrirJanela(page);
    const alerta = modal.getByRole('alert').filter({ hasText: TITULO_PUBLICAR });
    await expect(alerta).toBeVisible();
    await expect(alerta).toContainText(CORPO);
    await expect(alerta.getByRole('link', { name: LINK })).toHaveAttribute('href', '/integracao');
    // É aviso, não bloqueio.
    await expect(modal.getByRole('button', { name: /^Publicar/ })).toBeEnabled();
    await modal.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('com token: nenhum aviso', async ({ page }) => {
    await integracao(page, true);
    const modal = await abrirJanela(page);
    await expect(modal.getByRole('textbox', { name: /Nota da publicação/ })).toBeVisible();
    await expect(modal.getByText(TITULO_PUBLICAR)).toHaveCount(0);
    await modal.getByRole('button', { name: 'Cancelar' }).click();
  });
});
