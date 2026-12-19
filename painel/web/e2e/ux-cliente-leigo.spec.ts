// Ajustes do teste como cliente leigo (frente B, feat/ux-cliente-leigo). So tela: nada aqui depende de API nova.
// O que a API nao deixa montar com dado real (teste bloqueado, lista de provedores vazia) e simulado na resposta, no navegador.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, limparSobrasE2E, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const etapa = (page: Page, nome: RegExp | string) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
const CELULAR = { width: 390, height: 844 };

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
});

test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
});

async function abrirEditor(page: Page, tamanho = { width: 1440, height: 900 }): Promise<string> {
  const a = await criarAgenteRascunho(api, `E2E leigo ${sufixo()}`);
  criados.push(a.id);
  await page.setViewportSize(tamanho);
  await page.goto(`/agentes/${a.id}`);
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return a.id;
}

/** Faz /validation responder com uma pendencia que bloqueia o teste, na etapa Identidade. */
async function bloquearTeste(page: Page) {
  await page.route('**/api/agents/*/validation', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    corpo.podeTestar = false;
    corpo.podePublicar = false;
    const identidade = corpo.etapas.find((e: { id: string }) => e.id === 'identidade');
    identidade.ok = false;
    identidade.pendencias.push({ etapa: 'identidade', campo: null, codigo: 'E2E_BLOQUEIO', mensagem: 'Pendência simulada pelo teste na Identidade.', bloqueia: 'teste_e_publicacao' });
    await rota.fulfill({ response: resposta, json: corpo });
  });
}

test.describe('última etapa do editor', () => {
  test('no lugar de "Próxima etapa" desabilitado, o botão abre o teste (ao lado, na tela larga)', async ({ page }) => {
    await abrirEditor(page);
    // O agente novo nasce com o teste bloqueado (falta o modelo de formatacao): abrir a etapa de IA preenche o recomendado e libera.
    await etapa(page, /IA e formatação/).click();
    await expect(page.getByRole('textbox', { name: 'Mensagem para o agente' })).toBeEnabled();
    await etapa(page, /Habilidades/).click();
    await expect(page.getByRole('button', { name: 'Próxima etapa' })).toHaveCount(0);
    // Com o teste fechado, o botao do rodape abre de novo e leva o foco para a caixa de mensagem.
    await page.getByRole('button', { name: 'Ocultar teste' }).click();
    await expect(page.getByRole('complementary', { name: 'Teste do agente' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Testar o agente' }).click();
    await expect(page.getByRole('complementary', { name: 'Teste do agente' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Mensagem para o agente' })).toBeFocused();
  });

  test('no celular, o botão abre o teste em tela cheia', async ({ page }) => {
    await abrirEditor(page, CELULAR);
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Habilidades' })).toBeVisible();
    await page.getByRole('button', { name: 'Testar o agente' }).click();
    await expect(page.getByRole('dialog', { name: 'Testar o agente' })).toBeVisible();
  });
});

test.describe('consumo e webhook em um bloco só', () => {
  test('tela larga: o bloco vem recolhido, com a situação no resumo, e os avisos não se repetem fora dele', async ({ page }) => {
    await abrirEditor(page);
    const bloco = page.locator('details.u-editor__resumo');
    await expect(bloco).toHaveCount(1);
    await expect(bloco).not.toHaveAttribute('open', '');
    await expect(bloco.locator('summary')).toContainText('Consumo e webhook');
    await expect(bloco.locator('summary')).toContainText('Webhook ainda não gerado');
    // O texto do webhook existe uma vez so, dentro do bloco, e so aparece ao abrir.
    await expect(page.getByText('Webhook ainda não gerado')).toHaveCount(1);
    await expect(page.getByText(/O endereço do webhook ainda não foi gerado/)).toHaveCount(0);
    const detalhe = bloco.getByText(/Falta gerar o endereço do webhook/);
    await expect(detalhe).toBeHidden();
    await bloco.locator('summary').click();
    await expect(detalhe).toBeVisible();
    await expect(bloco.getByText(/Estimativa por mensagem/)).toBeVisible();
  });

  test('celular: o conteúdo da etapa aparece na primeira tela, sem rolar, e o bloco fica depois do cartão da etapa', async ({ page }) => {
    await abrirEditor(page, CELULAR);
    const bloco = page.locator('details.u-editor__resumo');
    await expect(bloco).toHaveCount(1);
    await expect(page.locator('.u-editor__miolo details.u-editor__resumo')).toHaveCount(1);
    await page.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Identidade' })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    // Primeiro campo da etapa dentro da primeira tela (sem rolagem).
    const campo = page.getByRole('textbox', { name: 'Nome do agente' });
    const caixa = await campo.boundingBox();
    expect(caixa, 'o campo "Nome do agente" precisa estar na tela').not.toBeNull();
    expect(caixa!.y + caixa!.height).toBeLessThanOrEqual(CELULAR.height);
  });
});

test.describe('teste bloqueado', () => {
  test('não manda escrever, desabilita a caixa e cada pendência tem "Ir para a etapa"', async ({ page }) => {
    await bloquearTeste(page);
    await abrirEditor(page);
    await etapa(page, /Regras/).click();
    const teste = page.getByRole('complementary', { name: 'Teste do agente' });
    await expect(teste.getByText('O teste está bloqueado')).toBeVisible();
    await expect(teste.getByText('Pendência simulada pelo teste na Identidade.')).toBeVisible();
    await expect(teste.getByText(/Envie uma mensagem para testar/)).toHaveCount(0);
    await expect(teste.getByText(/Escreva abaixo para conversar/)).toHaveCount(0);
    const caixa = teste.getByRole('textbox', { name: 'Mensagem para o agente' });
    await expect(caixa).toBeDisabled();
    await expect(caixa).not.toHaveAttribute('placeholder', /Escreva/);
    await teste.getByRole('button', { name: 'Ir para a etapa Identidade' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Identidade' })).toBeVisible();
  });

  test('no celular, "Ir para a etapa" fecha o teste em tela cheia e mostra a etapa', async ({ page }) => {
    await bloquearTeste(page);
    await abrirEditor(page, CELULAR);
    await page.getByRole('button', { name: 'Testar', exact: true }).click();
    const teste = page.getByRole('dialog', { name: 'Testar o agente' });
    await teste.getByRole('button', { name: 'Ir para a etapa Identidade' }).click();
    await expect(teste).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Identidade' })).toBeVisible();
  });
});

test('lista "Provedor de IA" vazia: diz que a Upp ainda não liberou, em vez de "Nenhuma opção disponível"', async ({ page }) => {
  await page.route('**/api/providers/disponiveis', (rota) => rota.fulfill({ json: { itens: [] } }));
  await abrirEditor(page);
  await etapa(page, /IA e formatação/).click();
  await page.getByRole('combobox', { name: 'Provedor de IA' }).click();
  await expect(page.getByText('A Upp ainda não liberou nenhum provedor de IA para a sua empresa. Fale com a Upp.')).toBeVisible();
  await expect(page.getByText('Nenhuma opção disponível.')).toHaveCount(0);
});

test('etapas Habilidades e Comportamento: o título da etapa não se repete dentro do cartão', async ({ page }) => {
  await abrirEditor(page);
  for (const nome of ['Habilidades', 'Comportamento']) {
    await etapa(page, new RegExp(nome)).click();
    const cartao = page.locator('section.u-editor__cartao');
    await expect(cartao.getByRole('heading', { level: 2, name: nome })).toBeVisible();
    await expect(cartao.getByRole('heading', { name: new RegExp(`^${nome}`) })).toHaveCount(1);
  }
});

test('celular, Habilidades da empresa: o botão de ligar fica dentro da tela', async ({ page }) => {
  await page.setViewportSize(CELULAR);
  await page.goto('/habilidades');
  await aguardarCasca(page);
  const lista = page.getByRole('list', { name: 'Habilidades da empresa' });
  await expect(lista).toBeVisible();
  const botoes = lista.getByRole('switch');
  await expect(botoes.first()).toBeVisible();
  const total = await botoes.count();
  expect(total).toBeGreaterThan(0);
  for (let i = 0; i < total; i++) {
    const caixa = await botoes.nth(i).boundingBox();
    expect(caixa!.x).toBeGreaterThanOrEqual(0);
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(CELULAR.width);
  }
  // A pagina nao rola para o lado.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
