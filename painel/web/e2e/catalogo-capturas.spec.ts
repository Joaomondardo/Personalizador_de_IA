// E1.1, E1.2 e E7.1: telas do catálogo de agentes, com capturas para a revisão do PR #4 (Downloads/etapa4-capturas/catalogo).
// Cliente: "Escolher no catálogo" (modal com os agentes publicados) e a lista de agentes sem o indicador de vagas.
// Upp: aba "Catálogo" do perfil "Atendimento geral" (publicado no catálogo, perfil de demonstração).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, acessoLiberado, clienteApi, linkDeEntrada, PASTA_EVIDENCIAS, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'catalogo');

/**
 * Sessão de cada conta, guardada num arquivo depois da primeira entrada pelo link (equivalente ao storageState do Playwright). A entrada pela
 * tela /entrar passa pelo limite da API (10 por minuto por endereço); com --repeat-each, entrar a cada repetição batia no limite (429) e a
 * tela mostrava "Acesso indisponível". O arquivo fica na pasta de saída do Playwright, que é limpa a cada execução: cada conta entra uma vez
 * por execução, e as repetições seguintes (mesmo num processo de teste novo) reaproveitam os cookies.
 */
async function entrarUmaVez(page: Page, chave: string, link: string, aguardar: () => Promise<void>): Promise<void> {
  const arquivo = join(test.info().project.outputDir, `.sessao-${chave}.json`);
  if (existsSync(arquivo)) {
    await page.context().addCookies((JSON.parse(readFileSync(arquivo, 'utf8')) as { cookies: Parameters<BrowserContext['addCookies']>[0] }).cookies);
    return;
  }
  await page.goto(link);
  await aguardar();
  await page.context().storageState({ path: arquivo });
}

test.describe.configure({ mode: 'serial' });

test.describe('E1: catálogo de agentes', () => {
  let api: ClienteApi;

  test.beforeAll(async () => {
    api = await clienteApi('alfa');
  });

  test('cliente: lista de agentes sem indicador de vagas e o modal "Escolher no catálogo"', async ({ page }) => {
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
    await page.setViewportSize({ width: 1440, height: 900 });
    // Sem animação: a captura do modal sai com ele já opaco.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await entrarUmaVez(page, 'alfa', linkDeEntrada('alfa', { pessoaId: 'e2e-catalogo', pessoaNome: 'Pessoa do Catálogo' }), () => aguardarCasca(page));
    await page.goto('/agentes');
    await aguardarCasca(page);
    const escolher = page.getByRole('button', { name: 'Escolher no catálogo' }).first();
    await expect(escolher).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Agentes em uso' })).toHaveCount(0);
    await page.screenshot({ path: join(PASTA, 'lista-de-agentes.png'), fullPage: true });

    await escolher.click();
    const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
    await expect(modal).toBeVisible();
    // Os dois perfis de demonstração ficam publicados no catálogo (contratos, E1; aceito pelo João, 18/12).
    await expect(modal.getByText('Atendimento geral').first()).toBeVisible();
    await page.screenshot({ path: join(PASTA, 'escolher-no-catalogo.png'), fullPage: true });
  });

  test('Upp: aba "Catálogo" do perfil', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await entrarUmaVez(page, 'upp', linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }), () => expect(page).toHaveURL(/\/upp\/empresas$/));
    await page.goto('/upp/perfis');
    await aguardarCasca(page);
    await page.getByRole('link', { name: 'Atendimento geral' }).first().click();
    const abas = page.getByRole('tablist');
    await abas.getByRole('tab', { name: /^Catálogo/ }).click();
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await page.screenshot({ path: join(PASTA, 'upp-perfil-aba-catalogo.png'), fullPage: true });
  });
});
