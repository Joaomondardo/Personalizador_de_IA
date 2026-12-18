// Tema claro / escuro / sistema: atributo html[data-theme], persistencia em localStorage e acompanhamento do sistema.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, entrarComo } from './ajudantes';

const CHAVE = 'up.theme.preference';
const grupoTema = (page: Page) => page.getByRole('complementary', { name: 'Menu principal' }).getByRole('group', { name: 'Tema' });

async function abrir(page: Page) {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/agentes');
  await aguardarCasca(page);
  await expect(grupoTema(page)).toBeVisible();
}

test.describe('tema', () => {
  test.beforeEach(async ({ context }) => {
    await entrarComo(context, 'alfa');
  });

  test('sem escolha, o painel segue o sistema (Sistema marcado) em claro e em escuro', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await abrir(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(grupoTema(page).getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('Escuro e Claro mudam data-theme na hora, marcam o botao e gravam a preferencia', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await abrir(page);
    await grupoTema(page).getByRole('button', { name: 'Escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(grupoTema(page).getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE)).toBe('escuro');
    await grupoTema(page).getByRole('button', { name: 'Claro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE)).toBe('claro');
  });

  test('a escolha persiste ao recarregar e ao trocar de tela, mesmo com o sistema no outro tema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await abrir(page);
    await grupoTema(page).getByRole('button', { name: 'Escuro' }).click();
    await page.reload();
    await aguardarCasca(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(grupoTema(page).getByRole('button', { name: 'Escuro' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('complementary', { name: 'Menu principal' }).getByRole('link', { name: 'Base de conhecimento' }).click();
    await expect(page).toHaveURL(/\/bases$/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('o tema ja esta aplicado antes da hidratacao (sem piscar claro): o script do head escreve data-theme', async ({ page }) => {
    await page.addInitScript((c) => localStorage.setItem(c, 'escuro'), CHAVE);
    await page.emulateMedia({ colorScheme: 'light' });
    const resposta = page.goto('/agentes', { waitUntil: 'commit' });
    await resposta;
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-theme'));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('Sistema volta a acompanhar o sistema depois de uma escolha fixa', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await abrir(page);
    await grupoTema(page).getByRole('button', { name: 'Claro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await grupoTema(page).getByRole('button', { name: 'Sistema' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate((c) => localStorage.getItem(c), CHAVE)).not.toMatch(/^(claro|escuro)$/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('preferencia invalida no armazenamento cai em Sistema', async ({ page }) => {
    await page.addInitScript((c) => localStorage.setItem(c, 'roxo'), CHAVE);
    await page.emulateMedia({ colorScheme: 'light' });
    await abrir(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(grupoTema(page).getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('em tela estreita o tema fica no menu da conta da barra superior', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.locator('header.u-topbar-movel').getByRole('button', { name: /^Menu da conta de/ }).click();
    const grupo = page.getByRole('group', { name: 'Tema' }).last();
    await grupo.getByRole('button', { name: 'Escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});
