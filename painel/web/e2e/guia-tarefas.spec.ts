// GUI-2 (DEV-368): páginas Guias (cliente e equipe Upp) e Guia rápido no topo do editor, no formato por tarefa.
// A busca leva ao trecho (destaque e índice que aponta o trecho); "Ir para" a etapa só no editor (fora dele não há agente aberto);
// no editor o guia abre filtrado pela etapa atual, com "Ver todas as tarefas" (P15, João, 18/12); o guia da Upp é separado;
// tela estreita; nada encontrado mostra a lista. Conteúdo do cliente: o "Guia funcional" do Mateus (21/12), fiel ao documento
// (as 12 tarefas dele e a do horário da equipe, E8.1, com texto, capturas, passos, tabelas e quadros; sumário com links e "Voltar ao sumário").
// Textos do rascunho parte 2, seção 8, copiados ao pé da letra. Capturas em PASTA_EVIDENCIAS/gui2-guia (fora do repositório).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, guiaDaUpp, limparSobrasE2E, PASTA_EVIDENCIAS, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'gui2-guia');
let passo = 0;

const R2_8_NADA_TITULO = 'Nenhuma tarefa encontrada';
const R2_8_NADA_TEXTO = 'Tente outra palavra, ou veja a lista de tarefas abaixo.';
const R2_8_VER_TODAS = 'Ver todas as tarefas';
const VISAO = 'O que você precisa fazer?';
const CRIAR = 'Como escolher o perfil e criar um agente';
const TOM = 'Como ajustar a apresentação e a linguagem';
const EMPRESA = 'Como atualizar produtos, contatos e horários';
const VINCULAR = 'Como vincular a base e resolver pendências';
const MODELO = 'Como escolher o modelo e conferir o rascunho';
const TODAS = [
  VISAO,
  'Como localizar e editar o agente certo',
  CRIAR,
  'Como definir o objetivo do atendimento',
  TOM,
  EMPRESA,
  'Como orientar uma transferência para a equipe',
  'Como definir o horário da equipe',
  'Como criar uma base e inserir conteúdo',
  VINCULAR,
  MODELO,
  'Como publicar e recuperar uma versão',
  'Por que o agente não responde no Uppchannel?',
];

type Escopo = Page | ReturnType<Page['getByRole']>;
const tarefa = (escopo: Escopo, titulo: string) => escopo.getByRole('article', { name: titulo });
const passoAchado = (escopo: Escopo) => escopo.locator('li.u-guia__passo--achado');
const linhaAchada = (escopo: Escopo) => escopo.locator('tr.u-guia__linha--achada');

async function foto(page: Page, nome: string, inteira = false) {
  passo += 1;
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  // A gaveta entra com animação: a captura espera ela terminar.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((x) => x.effect?.getComputedTiming().iterations !== Infinity).map((x) => x.finished)));
  await page.screenshot({ path: join(PASTA, `${String(passo).padStart(2, '0')}-${nome}.png`), fullPage: inteira });
}

/** A busca só filtra depois da hidratação: repete o preenchimento até a lista reagir. */
async function buscar(page: Page, escopo: Escopo, termo: string, esperar: () => Promise<void>) {
  await expect(async () => {
    await escopo.getByRole('searchbox').fill(termo, { timeout: 1000 });
    await esperar();
  }).toPass({ timeout: 15_000 });
}

/** Todas as capturas da página carregaram (largura natural maior que zero). */
async function capturasCarregadas(page: Page) {
  const imagens = page.locator('article.u-guia figure img');
  await expect(imagens).toHaveCount(12);
  for (const img of await imagens.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
}

test.describe.configure({ mode: 'serial' });

test.describe('GUI-2: guia por tarefa', () => {
  test.beforeAll(() => mkdirSync(PASTA, { recursive: true }));

  test('página do cliente: as 12 tarefas do guia do Mateus e a do horário da equipe, com capturas, tabelas, quadros, etapa como texto e sem "Ir para"', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/guias');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guias');
    await expect(page.getByText('Como configurar o atendimento da sua empresa, testar as respostas e publicar seu agente no Uppchannel.')).toBeVisible();
    await expect(page.locator('article.u-guia h2')).toHaveText(TODAS);
    await expect(tarefa(page, VISAO).getByText('Tarefa 1 · Agentes de IA / Visão geral')).toBeVisible();
    await expect(tarefa(page, CRIAR).getByText('Tarefa 3 · Agentes de IA / Criação')).toBeVisible();
    // Etapa como texto (a principal e as relacionadas); tarefa geral sem etapa.
    await expect(tarefa(page, TOM).getByText('Etapa: Como o seu agente se apresenta', { exact: true })).toBeVisible();
    await expect(tarefa(page, VINCULAR).getByText('Etapa: Conhecimento', { exact: true })).toBeVisible();
    await expect(tarefa(page, VISAO).getByText(/^Etapas?:/)).toHaveCount(0);
    // Blocos do documento: tabela com cabeçalho, passos numerados, quadro de destaque.
    const perfis = tarefa(page, CRIAR).getByRole('table');
    await expect(perfis.getByRole('columnheader')).toHaveText(['Perfil', 'Quando escolher']);
    await expect(perfis.getByRole('rowheader')).toHaveCount(8);
    await expect(tarefa(page, CRIAR).getByRole('heading', { name: 'Como iniciar o rascunho' })).toBeVisible();
    await expect(tarefa(page, CRIAR).getByRole('complementary', { name: 'O seu editor tem menos etapas?' })).toBeVisible();
    await expect(tarefa(page, CRIAR).getByText('Atendimento geral')).toHaveCount(0);
    await expect(tarefa(page, CRIAR).locator('strong', { hasText: 'Criar agente' })).toBeVisible();
    // Fora do editor não há "Ir para" nas tarefas (a casca tem o seu próprio atalho "Ir para o conteúdo", que não conta aqui).
    const cartoes = page.locator('article.u-guia');
    await expect(cartoes.getByRole('button', { name: /^Ir para/ })).toHaveCount(0);
    await expect(cartoes.getByRole('link', { name: /^Ir para/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: R2_8_VER_TODAS })).toHaveCount(0);
    await foto(page, 'cliente-lista');
    await capturasCarregadas(page);
    await foto(page, 'cliente-pagina-inteira', true);
  });

  test('sumário: cada linha abre a tarefa, "tarefa N" no texto leva à tarefa e "Voltar ao sumário" volta', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto('/guias');
    await aguardarCasca(page);
    const sumario = tarefa(page, VISAO).getByRole('table').first();
    await expect(sumario.getByRole('link')).toHaveCount(12);
    await sumario.getByRole('link', { name: 'Escolher o modelo e simular uma conversa' }).click();
    await expect(page).toHaveURL(/#tarefa-modelo-teste$/);
    await expect(tarefa(page, MODELO).getByRole('heading', { name: MODELO })).toBeInViewport();
    await tarefa(page, MODELO).getByRole('link', { name: 'Voltar ao sumário' }).click();
    await expect(page).toHaveURL(/#tarefa-visao-geral$/);
    await expect(tarefa(page, VISAO).getByRole('heading', { name: VISAO })).toBeInViewport();
    await expect(tarefa(page, VISAO).getByRole('link', { name: 'Voltar ao sumário' })).toHaveCount(0);
    const link = tarefa(page, 'Como localizar e editar o agente certo').getByRole('link', { name: 'tarefa 3' });
    await expect(link).toHaveAttribute('href', '#tarefa-criar-agente');
    await link.click();
    await expect(tarefa(page, CRIAR).getByRole('heading', { name: CRIAR })).toBeInViewport();
  });

  test('a busca leva ao trecho: destaque da linha da tabela ou do passo e índice que aponta para ele', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto('/guias');
    await aguardarCasca(page);
    await buscar(page, page, 'informar horário', async () => {
      await expect(page.locator('article.u-guia')).toHaveCount(1, { timeout: 1000 });
    });
    const empresa = tarefa(page, EMPRESA);
    await expect(linhaAchada(empresa)).toHaveCount(1);
    await expect(linhaAchada(empresa)).toContainText('Use Informar horário para indicar quando a empresa abre.');
    const indice = page.getByRole('navigation', { name: 'Tarefas do guia' }).getByRole('link', { name: EMPRESA });
    await expect(indice).toHaveAttribute('href', /#tarefa-dados-empresa-b2-i3$/);
    await indice.click();
    await expect(linhaAchada(empresa)).toBeInViewport();
    await foto(page, 'cliente-busca-leva-a-linha');

    await buscar(page, page, 'reiniciar conversa', async () => {
      await expect(page.locator('article.u-guia h2')).toHaveText([MODELO], { timeout: 1000 });
    });
    await expect(passoAchado(page)).toHaveCount(1);
    await expect(passoAchado(page)).toContainText('Use Reiniciar conversa para começar outro cenário.');
    await expect(page.getByRole('navigation', { name: 'Tarefas do guia' }).getByRole('link', { name: MODELO })).toHaveAttribute('href', /#tarefa-modelo-teste-b5-i1$/);
    await foto(page, 'cliente-busca-leva-ao-passo');

    // Acerto no sinônimo: abre a tarefa do início, sem destaque.
    await buscar(page, page, 'jeito de falar', async () => {
      await expect(page.locator('article.u-guia h2')).toHaveText([TOM], { timeout: 1000 });
    });
    await expect(passoAchado(page)).toHaveCount(0);
    await expect(linhaAchada(page)).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Tarefas do guia' }).getByRole('link', { name: TOM })).toHaveAttribute('href', /#tarefa-identidade-tom$/);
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
    await expect(page.locator('article.u-guia h2')).toHaveText(TODAS);
    await expect(passoAchado(page)).toHaveCount(0);
    await foto(page, 'cliente-nada-encontrado');
  });

  for (const largura of [390, 820]) {
    test(`tela de ${largura}px: índice antes das tarefas, tabela cabe e nada passa da largura`, async ({ page, context }) => {
      await entrarComo(context, 'alfa');
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto('/guias');
      await aguardarCasca(page);
      const indice = page.getByRole('navigation', { name: 'Tarefas do guia' });
      await expect(indice).toBeVisible();
      if (largura < 600) {
        const yIndice = (await indice.boundingBox())!.y;
        const yTarefa = (await tarefa(page, VISAO).boundingBox())!.y;
        expect(yIndice).toBeLessThan(yTarefa);
      }
      await capturasCarregadas(page);
      const medidas = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth,
        janela: window.innerWidth,
        tabelas: [...document.querySelectorAll('.u-guia__tabela')].map((t) => t.scrollWidth - t.clientWidth),
        figuras: [...document.querySelectorAll('.u-guia__figura img')].map((i) => i.getBoundingClientRect().right - i.closest('article')!.getBoundingClientRect().right),
      }));
      expect(medidas.doc).toBeLessThanOrEqual(medidas.janela);
      expect(Math.max(...medidas.tabelas)).toBeLessThanOrEqual(1);
      expect(Math.max(...medidas.figuras)).toBeLessThanOrEqual(0);
      await tarefa(page, CRIAR).getByRole('table').scrollIntoViewIfNeeded();
      await foto(page, `cliente-${largura}px`);
    });
  }

  test('guia do cliente: nenhuma tarefa da Upp na página, nem buscando pelas palavras dela', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.goto('/guias');
    await aguardarCasca(page);
    const titulos = page.locator('article.u-guia h2');
    // Palavras que só o guia da Upp tem: a tela avisa e mostra a lista do próprio cliente.
    for (const termo of ['provedor', 'administrador', 'régua', 'nova empresa']) {
      await buscar(page, page, termo, async () => {
        await expect(page.getByText(R2_8_NADA_TITULO, { exact: true })).toBeVisible({ timeout: 1000 });
      });
      await expect(titulos).toHaveText(TODAS);
    }
    // Palavras que os dois guias têm: só tarefas do cliente.
    for (const termo of ['webhook', 'token']) {
      await buscar(page, page, termo, async () => {
        await expect(titulos.filter({ hasText: 'Por que o agente não responde no Uppchannel?' })).toHaveCount(1, { timeout: 1000 });
        expect(await titulos.count()).toBeLessThan(TODAS.length);
      });
      for (const titulo of await titulos.allTextContents()) expect(TODAS).toContain(titulo);
    }
    for (const t of (await guiaDaUpp()).tarefas) await expect(page.getByText(t.titulo, { exact: true })).toHaveCount(0);
  });

  test('guia da Upp separado: as 26 tarefas dela, na ordem, sem etapa nem "Ir para", e nenhuma do cliente', async ({ page, context }) => {
    const { tarefas } = await guiaDaUpp();
    expect(tarefas).toHaveLength(26);
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/upp/guias');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guias');
    const cartoes = page.locator('article.u-guia');
    await expect(cartoes.locator('h2')).toHaveText(tarefas.map((t) => t.titulo));
    await expect(cartoes.getByText(/^Etapas?:/)).toHaveCount(0);
    await expect(cartoes.getByText(/^Tarefa \d/)).toHaveCount(0);
    await expect(cartoes.getByRole('button', { name: /^Ir para/ })).toHaveCount(0);
    await expect(cartoes.getByRole('link', { name: 'Voltar ao sumário' })).toHaveCount(0);
    for (const titulo of TODAS) await expect(page.getByText(titulo, { exact: true })).toHaveCount(0);
    await foto(page, 'upp-lista');
    await foto(page, 'upp-pagina-inteira', true);
    await buscar(page, page, 'vazou', async () => {
      await expect(cartoes.locator('h2')).toHaveText(['Como trocar ou revogar o webhook de um agente?'], { timeout: 1000 });
    });
    // Celular: nada passa da largura.
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/upp/guias');
    await aguardarCasca(page);
    await expect(cartoes).toHaveCount(tarefas.length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await foto(page, 'upp-390px');
  });

  test('guia da Upp: se a API falhar, a tela avisa, e "Tentar de novo" traz as tarefas', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    let falhar = true;
    await page.route('**/api/upp-guide', (route) =>
      falhar ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ codigo: 'INDISPONIVEL', mensagem: 'Serviço indisponível.' }) }) : route.fallback(),
    );
    await page.goto('/upp/guias');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guias');
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar' })).toBeVisible();
    await expect(page.locator('article.u-guia')).toHaveCount(0);
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator('article.u-guia')).toHaveCount(26);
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
      await abrirEditor(page, /^\d*\s*Tom e identidade$/);
      await abrirGuia(page);
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText([TOM]);
      await expect(gaveta(page).getByText('Tarefas da etapa Como o seu agente se apresenta')).toBeVisible();
      // No editor, a etapa não aparece como texto (há o "Ir para").
      await expect(gaveta(page).getByText(/^Etapas?:/)).toHaveCount(0);
      await foto(page, 'editor-filtrado-pela-etapa');
      await gaveta(page).getByRole('button', { name: R2_8_VER_TODAS }).click();
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText(TODAS);
      await expect(gaveta(page).getByRole('button', { name: R2_8_VER_TODAS })).toHaveCount(0);
      const larguras = await gaveta(page).evaluate((el) => ({ conteudo: el.scrollWidth, gaveta: el.clientWidth }));
      expect(larguras.conteudo).toBeLessThanOrEqual(larguras.gaveta);
      await foto(page, 'editor-ver-todas');
    });

    test('no celular, o guia rápido cabe na tela', async ({ page }) => {
      await abrirEditor(page, /^\d*\s*Tom e identidade$/);
      await page.setViewportSize({ width: 390, height: 844 });
      await abrirGuia(page);
      await expect(gaveta(page).locator('article.u-guia h3')).toHaveText([TOM]);
      const larguras = await gaveta(page).evaluate((el) => ({ conteudo: el.scrollWidth, gaveta: el.clientWidth }));
      expect(larguras.conteudo).toBeLessThanOrEqual(larguras.gaveta);
      await foto(page, 'editor-390px');
    });

    test('"Ir para" leva à etapa da tarefa e fecha o guia', async ({ page }) => {
      await abrirEditor(page, /^\d*\s*Tom e identidade$/);
      await abrirGuia(page);
      await tarefa(gaveta(page), TOM).getByRole('button', { name: 'Ir para Tom e identidade' }).click();
      await expect(gaveta(page)).toHaveCount(0);
      await expect(etapa(page, /^\d*\s*Tom e identidade$/)).toHaveAttribute('aria-current', 'step');
      await expect(page.locator('#titulo-etapa')).toHaveText('Como o seu agente se apresenta');
      await foto(page, 'editor-ir-para-a-etapa');
    });

    test('busca no guia rápido leva ao passo e, sem resultado, mostra a lista da etapa', async ({ page }) => {
      await abrirEditor(page, /^\d*\s*Tom e identidade$/);
      await abrirGuia(page);
      await buscar(page, gaveta(page), 'exemplo de resposta', async () => {
        await expect(passoAchado(gaveta(page))).toHaveCount(1, { timeout: 1000 });
      });
      await expect(passoAchado(gaveta(page))).toContainText('Em Tom e identidade, escolha um estilo e leia o Exemplo de resposta.');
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
