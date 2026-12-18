// Barra lateral: tres modos por largura (gaveta < 960, trilho 960-1279, aberta >= 1280), escolha da pessoa com persistencia
// (html[data-barra]), teclado da gaveta (Tab, Esc, foco, inert) e screenshots de evidencia por largura, estado e tema.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { PASTA_EVIDENCIAS, aguardarCasca, entrarComo } from './ajudantes';

const LARGURAS = [375, 959, 960, 1279, 1280, 1440] as const;
const ALTURA = 800;
const modoEsperado = (l: number) => (l < 960 ? 'gaveta' : l < 1280 ? 'trilho' : 'aberta');

const barra = (page: Page) => page.locator('aside.u-sidebar'); // por CSS: na gaveta fechada o papel "complementary" esta fora da arvore de acessibilidade
const botaoRecolher = (page: Page) => barra(page).getByRole('button', { name: /^(Recolher|Expandir) menu$/ });
const abrirMenu = (page: Page) => page.getByRole('button', { name: 'Abrir menu' });

async function abrir(page: Page, rota = '/agentes') {
  await page.goto(rota);
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
}

async function larguraDaBarra(page: Page): Promise<number> {
  return Math.round((await barra(page).boundingBox())!.width);
}

async function foto(page: Page, nome: string) {
  mkdirSync(PASTA_EVIDENCIAS, { recursive: true });
  await page.waitForTimeout(350); // transicao de largura da barra
  await page.screenshot({ path: join(PASTA_EVIDENCIAS, `${nome}.png`), style: 'nextjs-portal { display: none !important; }' }); // oculta o selo do Next em desenvolvimento
}

test.describe('barra lateral por largura', () => {
  test.beforeEach(async ({ context }) => {
    await entrarComo(context, 'alfa');
  });

  for (const largura of LARGURAS) {
    test(`${largura}px: modo ${modoEsperado(largura)}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: ALTURA });
      await abrir(page);
      const modo = modoEsperado(largura);
      if (modo === 'gaveta') {
        await expect(abrirMenu(page)).toBeVisible();
        await expect(abrirMenu(page)).toHaveAttribute('aria-expanded', 'false');
        await expect(barra(page)).not.toBeInViewport();
        await expect(page.getByRole('main')).not.toHaveAttribute('inert', /.*/);
      } else {
        await expect(abrirMenu(page)).toBeHidden();
        await expect(barra(page)).toBeInViewport();
        await expect(botaoRecolher(page)).toBeVisible();
        const w = await larguraDaBarra(page);
        if (modo === 'trilho') {
          expect(w).toBeLessThan(120);
          await expect(botaoRecolher(page)).toHaveAccessibleName('Expandir menu');
          // No trilho o texto some, mas o link continua com nome acessivel.
          await expect(barra(page).getByRole('link', { name: 'Agentes', exact: true })).toBeVisible();
        } else {
          expect(w).toBeGreaterThan(200);
          await expect(botaoRecolher(page)).toHaveAccessibleName('Recolher menu');
          await expect(barra(page).getByText('Base de conhecimento')).toBeVisible();
        }
      }
      // Sem rolagem horizontal da pagina em nenhuma largura.
      const estouro = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(estouro).toBeLessThanOrEqual(0);
      // Sem escolha da pessoa, o atributo nao existe: o CSS decide pela largura.
      await expect(page.locator('html')).not.toHaveAttribute('data-barra', /.+/);
    });
  }

  test('nas bordas 959/960 e 1279/1280 o modo troca ao redimensionar a janela, sem recarregar', async ({ page }) => {
    await page.setViewportSize({ width: 959, height: ALTURA });
    await abrir(page);
    await expect(abrirMenu(page)).toBeVisible();
    await page.setViewportSize({ width: 960, height: ALTURA });
    await expect(abrirMenu(page)).toBeHidden();
    const trilho = await larguraDaBarra(page);
    await page.setViewportSize({ width: 1280, height: ALTURA });
    await expect.poll(() => larguraDaBarra(page)).toBeGreaterThan(trilho + 100);
    await page.setViewportSize({ width: 1279, height: ALTURA });
    await expect.poll(() => larguraDaBarra(page)).toBeLessThan(120);
  });
});

test.describe('escolha da pessoa e persistencia (html[data-barra])', () => {
  test.beforeEach(async ({ context }) => {
    await entrarComo(context, 'alfa');
  });

  test('recolher em tela larga grava data-barra=recolhida e sobrevive a recarregar e a trocar de tela', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: ALTURA });
    await abrir(page);
    expect(await larguraDaBarra(page)).toBeGreaterThan(200);
    await botaoRecolher(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-barra', 'recolhida');
    await expect.poll(() => larguraDaBarra(page)).toBeLessThan(120);
    expect(await page.evaluate(() => localStorage.getItem('up-barra-lateral'))).toBe('recolhida');

    await page.reload();
    await aguardarCasca(page);
    await expect(page.locator('html')).toHaveAttribute('data-barra', 'recolhida');
    expect(await larguraDaBarra(page)).toBeLessThan(120);

    await barra(page).getByRole('link', { name: 'Base de conhecimento' }).click();
    await expect(page).toHaveURL(/\/bases$/);
    await expect(page.locator('html')).toHaveAttribute('data-barra', 'recolhida');
    expect(await larguraDaBarra(page)).toBeLessThan(120);
  });

  test('expandir no trilho (1100px) grava data-barra=aberta e persiste', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: ALTURA });
    await abrir(page);
    expect(await larguraDaBarra(page)).toBeLessThan(120);
    await botaoRecolher(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-barra', 'aberta');
    await expect.poll(() => larguraDaBarra(page)).toBeGreaterThan(200);
    await page.reload();
    await aguardarCasca(page);
    await expect(page.locator('html')).toHaveAttribute('data-barra', 'aberta');
    expect(await larguraDaBarra(page)).toBeGreaterThan(200);
  });

  test('a escolha vale para as duas areas (cliente e Upp) e some se o armazenamento for limpo', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: ALTURA });
    await abrir(page);
    await botaoRecolher(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-barra', 'recolhida');
    await page.evaluate(() => localStorage.removeItem('up-barra-lateral'));
    await page.reload();
    await aguardarCasca(page);
    await expect(page.locator('html')).not.toHaveAttribute('data-barra', /.+/);
    expect(await larguraDaBarra(page)).toBeGreaterThan(200);
  });

  test('valor invalido no armazenamento e ignorado (nao quebra a tela)', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('up-barra-lateral', 'qualquer-coisa'));
    await page.setViewportSize({ width: 1440, height: ALTURA });
    await abrir(page);
    await expect(page.locator('html')).not.toHaveAttribute('data-barra', /.+/);
    expect(await larguraDaBarra(page)).toBeGreaterThan(200);
  });
});

test.describe('gaveta (menos de 960px): teclado, foco e inert', () => {
  test.beforeEach(async ({ context, page }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 375, height: ALTURA });
  });

  test('abrir leva o foco ao item ativo e deixa o resto da tela inert', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await expect(abrirMenu(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(barra(page)).toBeInViewport();
    const ativo = barra(page).getByRole('link', { name: 'Agentes', exact: true });
    await expect(ativo).toHaveAttribute('aria-current', 'page');
    await expect(ativo).toBeFocused();
    await expect(page.getByRole('main')).toHaveAttribute('inert', '');
    await expect(page.locator('header.u-topbar-movel')).toHaveAttribute('inert', '');
    await expect(barra(page)).not.toHaveAttribute('inert', /.*/);
  });

  test('Tab e Shift+Tab nunca levam o foco para a tela de tras (conteudo e barra superior ficam inert)', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await expect(barra(page).getByRole('link', { name: 'Agentes', exact: true })).toBeFocused();
    // Dentro da gaveta, ou fora do documento (volta ao navegador, activeElement = body): nunca em main nem na barra superior.
    const atras = () => page.evaluate(() => Boolean(document.activeElement?.closest('main, header.u-topbar-movel')));
    const naGaveta = new Set<string>();
    for (const tecla of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press(tecla);
        expect(await atras(), `${tecla} ${i + 1} alcancou a tela de tras`).toBe(false);
        const t = await page.evaluate(() => (document.activeElement?.closest('aside.u-sidebar') ? (document.activeElement.textContent ?? '').trim() || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName : ''));
        if (t) naGaveta.add(t);
      }
    }
    // O ciclo passou por varios controles da propria gaveta (itens do menu, conta, tema).
    expect(naGaveta.size).toBeGreaterThan(5);
  });

  test('Esc fecha, devolve o foco ao botao Menu e tira o inert', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await expect(barra(page)).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(abrirMenu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(barra(page)).not.toBeInViewport();
    await expect(abrirMenu(page)).toBeFocused();
    await expect(page.getByRole('main')).not.toHaveAttribute('inert', /.*/);
    await expect(page.locator('header.u-topbar-movel')).not.toHaveAttribute('inert', /.*/);
  });

  test('o botao Fechar e o veu tambem fecham, com o foco de volta no botao Menu', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await barra(page).getByRole('button', { name: 'Fechar menu' }).click();
    await expect(barra(page)).not.toBeInViewport();
    await expect(abrirMenu(page)).toBeFocused();
    await abrirMenu(page).click();
    await expect(barra(page)).toBeInViewport();
    await page.mouse.click(370, 400); // fora da gaveta: cai no veu
    await expect(barra(page)).not.toBeInViewport();
    await expect(abrirMenu(page)).toBeFocused();
  });

  test('sem item ativo, o foco inicial vai ao primeiro item (nunca ao logo)', async ({ page }) => {
    await abrir(page, '/guias');
    await abrirMenu(page).click();
    await expect(barra(page).getByRole('link', { name: 'Guias', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    // Rota fora do menu (editor de agente nao existe sem id): usa a tela de agente inexistente.
    await page.goto('/agentes/00000000-0000-0000-0000-000000000000');
    await aguardarCasca(page);
    await abrirMenu(page).click();
    const foco = await page.evaluate(() => document.activeElement?.textContent?.trim());
    expect(foco).toBe('Agentes'); // /agentes/<id> pertence ao item Agentes
  });

  test('escolher um destino fecha a gaveta e leva a tela', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await barra(page).getByRole('link', { name: 'Base de conhecimento' }).click();
    await expect(page).toHaveURL(/\/bases$/);
    await expect(abrirMenu(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(barra(page)).not.toBeInViewport();
  });

  test('alargar a janela com a gaveta aberta fecha a gaveta e libera o conteudo', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await expect(page.getByRole('main')).toHaveAttribute('inert', '');
    await page.setViewportSize({ width: 1300, height: ALTURA });
    await expect(page.getByRole('main')).not.toHaveAttribute('inert', /.*/);
    await expect(barra(page)).toBeInViewport();
  });

  test('o botao Recolher da barra fixa nao existe na gaveta (so Fechar)', async ({ page }) => {
    await abrir(page);
    await abrirMenu(page).click();
    await expect(barra(page).getByRole('button', { name: 'Fechar menu' })).toBeVisible();
    await expect(botaoRecolher(page)).toBeHidden();
  });
});

test.describe('gaveta com movimento reduzido', () => {
  test('prefers-reduced-motion: reduce: abrir a gaveta tambem leva o foco ao item ativo', async ({ page, context }) => {
    // Regressao: com reduced-motion o foco ficava no <body> ao abrir a gaveta (visibility ainda oculta no primeiro commit).
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 375, height: ALTURA });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrir(page);
    await abrirMenu(page).click();
    await expect(barra(page).getByRole('link', { name: 'Agentes', exact: true })).toBeFocused();
  });
});

test.describe('evidencias visuais da barra lateral', () => {
  test.beforeEach(async ({ context }) => {
    await entrarComo(context, 'alfa');
  });

  for (const tema of ['claro', 'escuro'] as const) {
    test(`screenshots por largura e estado, tema ${tema}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('up.theme.preference', t), tema);
      for (const largura of LARGURAS) {
        await page.setViewportSize({ width: largura, height: ALTURA });
        await abrir(page);
        await expect(page.locator('html')).toHaveAttribute('data-theme', tema === 'claro' ? 'light' : 'dark');
        const modo = modoEsperado(largura);
        await foto(page, `barra-${largura}px-${modo}-${tema}`);
        if (modo === 'gaveta') {
          await abrirMenu(page).click();
          await expect(barra(page)).toBeInViewport();
          await foto(page, `barra-${largura}px-gaveta-aberta-${tema}`);
        }
      }
      // Escolha da pessoa: recolhida em tela larga e aberta no trilho.
      await page.setViewportSize({ width: 1440, height: ALTURA });
      await abrir(page);
      await botaoRecolher(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-barra', 'recolhida');
      await foto(page, `barra-1440px-recolhida-pela-pessoa-${tema}`);
      await page.setViewportSize({ width: 1100, height: ALTURA });
      await page.evaluate(() => localStorage.removeItem('up-barra-lateral'));
      await abrir(page);
      await botaoRecolher(page).click();
      await expect(page.locator('html')).toHaveAttribute('data-barra', 'aberta');
      await foto(page, `barra-1100px-aberta-pela-pessoa-${tema}`);
    });
  }
});
