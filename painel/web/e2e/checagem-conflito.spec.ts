// DEV-364: checagem de conflito entre as regras ao publicar (telas). A API e o motor rodam em demonstração: o adaptador de demonstração aponta
// conflito quando o mesmo texto está em "Temas a evitar" e em "Sempre mencionar" (sem rede, sem chave). Os textos conferidos aqui foram aprovados pelo João em 21/12
// (ModalPublicar.tsx, versoes/conteudo.tsx). Cada teste cria o próprio agente "E2E ..." e o arquiva no fim.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, limparSobrasE2E, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const FRASE_DEMO = 'Este item aparece em dois lugares que pedem o contrário um do outro.';
const TITULO_CONFLITO = 'Revise estas regras antes de publicar';
const ABERTURA = 'Encontramos regras que podem se contradizer.';
const RODAPE = 'Ao publicar mesmo assim, o agente pode responder de forma contraditória. A confirmação fica registrada.';

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
  await garantirEmpresaPublicada(api);
});
test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
  await limparSobrasE2E(api);
});
test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
});

/** Agente com o mesmo texto em "Sempre mencionar" e em "Temas a evitar" (transferência ligada, que os temas exigem). */
async function agenteComConflito(temas = 'frete gratis'): Promise<string> {
  const { id } = await criarAgenteRascunho(api, `E2E conflito ${sufixo()}`);
  criados.push(id);
  const det = (await api.get(`/agents/${id}`)).corpo;
  const ativas = [...(det.config.habilidades.ativas as string[]).filter((h) => h !== 'transferir_para_equipe'), 'transferir_para_equipe'];
  const r = await api.patch(`/agents/${id}/draft`, {
    patch: { 'habilidades.ativas': ativas, 'regras.informacoesMencionar': ['Frete grátis'], 'regras.temasEvitar': [temas] },
    revisaoBase: det.revisaoRascunho,
  });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return id;
}

async function abrirModal(page: Page, id: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  // Agente novo nasce sem modelo de formatação: abrir a etapa faz o editor pré-preencher o recomendado (como agentes.spec.ts).
  await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Modelo de IA/ }).click();
  const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
  await expect(publicar).toBeVisible();
  const bloqueado = await publicar.isDisabled();
  test.fixme(bloqueado, 'Publicar bloqueado pelo próprio produto neste ambiente (pendência de configuração).');
  await publicar.click();
  const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
  await expect(modal).toBeVisible();
  await modal.getByRole('textbox', { name: /Nota da publicação/ }).fill('Publicação do teste de conflito.');
  return modal;
}

const dialogoDeConflito = (page: Page) => page.getByRole('dialog', { name: TITULO_CONFLITO });

test('conflito: o modal mostra o título, a frase da IA, os itens e só duas saídas; nada é publicado', async ({ page }) => {
  const id = await agenteComConflito();
  const modal = await abrirModal(page, id);
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  const conflito = dialogoDeConflito(page);
  await expect(conflito).toBeVisible();
  // A revisão por etapa sai de cena: a janela troca para o aviso.
  await expect(conflito.getByText('Revise antes de publicar')).toBeHidden();
  await expect(conflito.getByText(ABERTURA)).toBeVisible();
  await expect(conflito.getByRole('heading', { name: 'O que pode estar em conflito' })).toBeVisible();
  await expect(conflito.getByText(FRASE_DEMO)).toBeVisible();
  await expect(conflito.getByText('Temas a evitar', { exact: false }).first()).toBeVisible();
  await expect(conflito.getByText('Sempre mencionar', { exact: false }).first()).toBeVisible();
  await expect(conflito.getByText(RODAPE)).toBeVisible();
  await expect(conflito.getByRole('button', { name: 'Voltar e ajustar' })).toBeVisible();
  await expect(conflito.getByRole('button', { name: 'Publicar mesmo assim' })).toBeVisible();
  // Nada publicado.
  expect((await api.get(`/agents/${id}`)).corpo.versaoPublicada).toBeNull();
});

test('"Voltar e ajustar" fecha o modal e leva à etapa Regras, sem publicar', async ({ page }) => {
  const id = await agenteComConflito();
  const modal = await abrirModal(page, id);
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await dialogoDeConflito(page).getByRole('button', { name: 'Voltar e ajustar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Regras' })).toBeVisible();
  expect((await api.get(`/agents/${id}`)).corpo.versaoPublicada).toBeNull();
});

test('"Publicar mesmo assim" publica, e o histórico marca a versão como publicada com conflito confirmado', async ({ page }) => {
  const id = await agenteComConflito();
  const modal = await abrirModal(page, id);
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  const conflito = dialogoDeConflito(page);
  await conflito.getByRole('button', { name: 'Publicar mesmo assim' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });
  const detalhe = (await api.get(`/agents/${id}`)).corpo;
  expect(detalhe.estado).toBe('PUBLICADO');
  await page.goto(`/agentes/${id}/versoes`);
  const selo = page.getByText('Publicada com conflito confirmado');
  await expect(selo).toBeVisible();
  // O selo convive com o resumo por etapa da mesma versão.
  await page.getByRole('button', { name: 'Ver', exact: true }).click();
  const resumo = page.getByRole('dialog');
  await expect(resumo.getByRole('heading', { name: 'Regras', exact: true })).toBeVisible();
  await expect(resumo.getByText('Frete grátis').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(selo).toBeVisible();
  // E o agente recém-publicado não pede para publicar de novo.
  expect(detalhe.promptDesatualizado).toBe(false);
});

test('enquanto confere, o botão diz "Conferindo as regras…" e não deixa clicar de novo', async ({ page }) => {
  const id = await agenteComConflito();
  await page.route('**/api/agents/*/publish', async (rota) => {
    await new Promise((r) => setTimeout(r, 2_000));
    await rota.continue();
  });
  const modal = await abrirModal(page, id);
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await expect(modal.getByRole('button', { name: /Conferindo as regras/ })).toBeDisabled();
  await expect(dialogoDeConflito(page)).toBeVisible({ timeout: 30_000 });
});

test('com a checagem desligada no servidor, o botão diz "Publicando...", mesmo com regra do cliente', async ({ page }) => {
  const id = await agenteComConflito('Negociação de dívida');
  // O servidor de teste está em demonstração (checagem ligada): a resposta da revisão é trocada pela de um servidor com ela desligada.
  await page.route('**/api/agents/*/review', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    expect(corpo.confereRegras).toBe(true);
    await rota.fulfill({ response: resposta, json: { ...corpo, confereRegras: false } });
  });
  await page.route('**/api/agents/*/publish', async (rota) => {
    await new Promise((r) => setTimeout(r, 2_000));
    await rota.continue();
  });
  const modal = await abrirModal(page, id);
  await expect(modal.getByText('Revise antes de publicar')).toBeVisible();
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await expect(modal.getByRole('button', { name: /Publicando/ })).toBeDisabled();
  await expect(modal.getByRole('button', { name: /Conferindo/ })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });
});

test('a checagem não rodou: publica e mostra o aviso discreto', async ({ page }) => {
  // Listas sem repetição: a publicação passa de verdade. A resposta é trocada por "a checagem não rodou" (o motivo real, falha da IA, só existe fora da demonstração).
  const id = await agenteComConflito('Negociação de dívida');
  await page.route('**/api/agents/*/publish', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    await rota.fulfill({ response: resposta, json: { ...corpo, checagem: 'nao_rodou' } });
  });
  const modal = await abrirModal(page, id);
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await expect(page.getByText('Publicado. Não conseguimos conferir as regras desta vez.')).toBeVisible({ timeout: 30_000 });
});

test('com pendência bloqueante não há "Publicar mesmo assim": só o erro de sempre', async ({ page }) => {
  const id = await agenteComConflito();
  await page.route('**/api/agents/*/publish', (rota) =>
    rota.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ codigo: 'PUBLICACAO_BLOQUEADA', mensagem: 'Resolva as pendências do agente antes de publicar.', detalhes: { pendencias: [{ mensagem: 'Pendência de teste.' }] } }),
    }),
  );
  const modal = await abrirModal(page, id);
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await expect(modal.getByText('Resolva as pendências do agente antes de publicar.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Publicar mesmo assim' })).toHaveCount(0);
  await expect(dialogoDeConflito(page)).toHaveCount(0);
});
