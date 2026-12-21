// GUI-2 (DEV-368): páginas Guias (cliente e equipe Upp) e Guia rápido no topo do editor, no formato por tarefa.
// A busca leva ao passo (destaque e índice que aponta o passo); "Ir para" a etapa só no editor (fora dele não há agente aberto);
// no editor o guia abre filtrado pela etapa atual, com "Ver todas as tarefas" (P15, João, 18/12); o guia da Upp é separado;
// tela estreita; nada encontrado mostra a lista. Conteúdo: só os 2 exemplos da formato-guia (seção 6) até o GUI-3 (João, 18/12).
// Textos do rascunho parte 2, seção 8, copiados ao pé da letra. Capturas em PASTA_EVIDENCIAS/gui2-guia (fora do repositório).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { TAREFAS_UPP } from '../src/app/_guias/tarefas';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, limparSobrasE2E, PASTA_EVIDENCIAS, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'gui2-guia');
let passo = 0;

const R2_8_NADA_TITULO = 'Nenhuma tarefa encontrada';
const R2_8_NADA_TEXTO = 'Tente outra palavra, ou veja a lista de tarefas abaixo.';
const R2_8_VER_TODAS = 'Ver todas as tarefas';
const TOM = 'Como mudar o tom do agente?';
const DOCUMENTO = 'Como adicionar um documento à base de conhecimento?';

const tarefa = (escopo: Page | ReturnType<Page['getByRole']>, titulo: string) => escopo.getByRole('article', { name: titulo });
const passoAchado = (escopo: Page | ReturnType<Page['getByRole']>) => escopo.locator('li.u-guia__passo--achado');

async function foto(page: Page, nome: string) {
  passo += 1;
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  await page.screenshot({ path: join(PASTA, `${String(passo).padStart(2, '0')}-${nome}.png`) });
}

/** A busca só filtra depois da hidratação: repete o preenchimento até a lista reagir. */
async function buscar(page: Page, escopo: Page | ReturnType<Page['getByRole']>, termo: string, esperar: () => Promise<void>) {
  await expect(async () => {
    await escopo.getByRole('searchbox').fill(termo, { timeout: 1000 });
    await esperar();
  }).toPass({ timeout: 15_000 });
}

test.describe.configure({ mode: 'serial' });

test.describe('GUI-2: guia por tarefa', () => {
  test.beforeAll(() => mkdirSync(PASTA, { recursive: true }));

  test('página do cliente: tarefas na ordem do fluxo, com etapa como texto e sem "Ir para"', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/guias');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guias');
    const titulos = page.locator('article.u-guia h2');
    await expect(titulos).toHaveText([TOM, DOCUMENTO]);
    await expect(tarefa(page, TOM).getByRole('listitem')).toHaveCount(5);
    await expect(tarefa(page, TOM).getByText('Etapa: Tom de voz')).toBeVisible();
    await expect(tarefa(page, DOCUMENTO).getByText('Etapa: Conhecimento')).toBeVisible();
    // Fora do editor não há "Ir para" nas tarefas (a casca tem o seu próprio atalho "Ir para o conteúdo", que não conta aqui).
    const cartoes = page.locator('article.u-guia');
    await expect(cartoes.getByRole('button', { name: /^Ir para/ })).toHaveCount(0);
    await expect(cartoes.getByRole('link', { name: /^Ir para/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: R2_8_VER_TODAS })).toHaveCount(0);
    await foto(page, 'cliente-lista');
  });

  test('a busca leva ao passo: destaque do passo e índice que aponta para ele', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto('/guias');
    await aguardarCasca(page);
    await buscar(page, page, 'status do item', async () => {
      await expect(page.locator('article.u-guia')).toHaveCount(1, { timeout: 1000 });
    });
    const doc = tarefa(page, DOCUMENTO);
    await expect(passoAchado(doc)).toHaveCount(1);
    await expect(passoAchado(doc)).toContainText('Acompanhe o status do item na lista da base');
    const indice = page.getByRole('navigation', { name: 'Tarefas do guia' }).getByRole('link', { name: DOCUMENTO });
    await expect(indice).toHaveAttribute('href', /#tarefa-adicionar-documento-passo-4$/);
    await indice.click();
    await expect(passoAchado(doc)).toBeInViewport();
    await foto(page, 'cliente-busca-leva-ao-passo');

    // Acerto no sinônimo (sem passo): abre a tarefa do início, sem destaque.
    await buscar(page, page, 'jeito de falar', async () => {
      await expect(page.locator('article.u-guia h2')).toHaveText([TOM], { timeout: 1000 });
    });
    await expect(passoAchado(page)).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Tarefas do guia' }).getByRole('link', { name: TOM })).toHaveAttribute('href', /#tarefa-mudar-tom$/);
  });

  test('nada encontrado: aviso e a lista de tarefas abaixo, não uma tela vazia', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/guias');
    await aguardarCasca(page);
    await buscar(page, page, 'palavra que nao existe', async () => {
      await expect(page.getByText(R2_8_NADA_TITULO, { exact: true })).toBeVisible({ timeout: 1000 });
    });
    await expect(page.getByText(R2_8_NADA_TEXTO, { exact: true })).toBeVisible();
    await expect(page.locator('article.u-guia h2')).toHaveText([TOM, DOCUMENTO]);
    await expect(passoAchado(page)).toHaveCount(0);
    await foto(page, 'cliente-nada-encontrado');
  });

  test('tela estreita: índice antes das tarefas e nada passa da largura', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/guias');
    await aguardarCasca(page);
    const indice = page.getByRole('navigation', { name: 'Tarefas do guia' });
    await expect(indice).toBeVisible();
    const yIndice = (await indice.boundingBox())!.y;
    const yTarefa = (await tarefa(page, TOM).boundingBox())!.y;
    expect(yIndice).toBeLessThan(yTarefa);
    const larguras = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, janela: window.innerWidth }));
    expect(larguras.doc).toBeLessThanOrEqual(larguras.janela);
    await foto(page, 'cliente-tela-estreita');
  });

  test('guia do cliente: nenhuma tarefa da Upp na página, nem buscando pelas palavras dela', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.goto('/guias');
    await aguardarCasca(page);
    const titulos = page.locator('article.u-guia h2');
    for (const termo of ['provedor', 'webhook', 'administrador', 'régua', 'token', 'nova empresa']) {
      // Sem resultado, a tela avisa e mostra a lista do próprio cliente.
      await buscar(page, page, termo, async () => {
        await expect(page.getByText(R2_8_NADA_TITULO, { exact: true })).toBeVisible({ timeout: 1000 });
      });
      await expect(titulos).toHaveText([TOM, DOCUMENTO]);
    }
    for (const t of TAREFAS_UPP) await expect(page.getByText(t.titulo, { exact: true })).toHaveCount(0);
  });

  test('guia da Upp separado: as tarefas dela, na ordem, sem etapa nem "Ir para", e nenhuma do cliente', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/upp/guias');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guias');
    await expect(page.locator('article.u-guia h2')).toHaveText(TAREFAS_UPP.map((t) => t.titulo));
    await expect(page.locator('article.u-guia').getByText(/^Etapa:/)).toHaveCount(0);
    await expect(page.locator('article.u-guia').getByRole('button', { name: /^Ir para/ })).toHaveCount(0);
    for (const titulo of [TOM, DOCUMENTO]) await expect(page.getByText(titulo)).toHaveCount(0);
    await foto(page, 'upp-lista');
    await buscar(page, page, 'vazou', async () => {
      await expect(page.locator('article.u-guia h2')).toHaveText(['Como trocar ou revogar o webhook de um agente?'], { timeout: 1000 });
    });
  });

  test.describe('Guia rápido no editor', () => {
    let api: ClienteApi;
    let agenteId: string | undefined;
    const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
    const gaveta = (page: Page) => page.getByRole('dialog', { name: 'Guia rápido' });

    async function abrirEditor(page: Page, nomeEtapa: RegExp) {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await entrarComo(page.context(), 'alfa');
      await page.goto(`/agentes/${agenteId}`);
      await aguardarCasca(page);
      await expect(async () => {
        await etapa(page, nomeEtapa).click({ timeout: 1000 });
        await expect(etapa(page, nomeEtapa)).toHaveAttribute('aria-current', 'step', { timeout: 1000 });
      }).toPass({ timeout: 15_000 });
    }
    async function abrirGuia(page: Page) {
      await page.getByRole('button', { name: 'Guia rápido' }).click();
      await expect(gaveta(page)).toBeVisible();
    }

    test.beforeAll(async () => {
      api = await clienteApi('alfa');
      await limparSobrasE2E(api);
      if (!(await acessoLiberado(api))) return;
      agenteId = (await criarAgenteRascunho(api, `E2E Guia ${sufixo()}`)).id;
    });

    test.afterAll(async () => {
      await arquivarAgente(api, agenteId);
    });

    test.beforeEach(() => {
      test.skip(!agenteId, 'A Demo Alfa nao tem o acesso liberado.');
    });

    test('abre filtrado pela etapa atual; "Ver todas as tarefas" tira o filtro', async ({ page }) => {
      await abrirEditor(page, /^\d*\s*Tom$/);
      await abrirGuia(page);
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText([TOM]);
      await expect(gaveta(page).getByText('Tarefas da etapa Tom de voz')).toBeVisible();
      await foto(page, 'editor-filtrado-pela-etapa');
      await gaveta(page).getByRole('button', { name: R2_8_VER_TODAS }).click();
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText([TOM, DOCUMENTO]);
      await expect(gaveta(page).getByRole('button', { name: R2_8_VER_TODAS })).toHaveCount(0);
      await foto(page, 'editor-ver-todas');
    });

    test('etapa sem tarefas abre com todas; "Ir para" leva à etapa e fecha o guia', async ({ page }) => {
      await abrirEditor(page, /^\d*\s*Identidade$/);
      await abrirGuia(page);
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText([TOM, DOCUMENTO]);
      await expect(gaveta(page).getByRole('button', { name: R2_8_VER_TODAS })).toHaveCount(0);
      await tarefa(gaveta(page), TOM).getByRole('button', { name: 'Ir para Tom' }).click();
      await expect(gaveta(page)).toHaveCount(0);
      await expect(etapa(page, /^\d*\s*Tom$/)).toHaveAttribute('aria-current', 'step');
      await expect(page.locator('#titulo-etapa')).toHaveText('Tom de voz');
      await foto(page, 'editor-ir-para-a-etapa');
    });

    test('busca no guia rápido leva ao passo e, sem resultado, mostra a lista da etapa', async ({ page }) => {
      await abrirEditor(page, /^\d*\s*Tom$/);
      await abrirGuia(page);
      await buscar(page, gaveta(page), 'exemplo de resposta', async () => {
        await expect(passoAchado(gaveta(page))).toHaveCount(1, { timeout: 1000 });
      });
      await expect(passoAchado(gaveta(page))).toContainText('Veja o exemplo de resposta, que aparece sozinho.');
      await foto(page, 'editor-busca-leva-ao-passo');
      await buscar(page, gaveta(page), 'pdf', async () => {
        await expect(gaveta(page).getByText(R2_8_NADA_TITULO, { exact: true })).toBeVisible({ timeout: 1000 });
      });
      await expect(gaveta(page).getByText(R2_8_NADA_TEXTO, { exact: true })).toBeVisible();
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText([TOM]);
      await foto(page, 'editor-nada-encontrado-na-etapa');
    });
  });
});
