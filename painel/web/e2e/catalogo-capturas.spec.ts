// E1.1, E1.2 e E7.1: telas do catálogo de agentes, com capturas para a revisão do PR #4 (Downloads/etapa4-capturas/catalogo).
// Cliente: "Escolher no catálogo" (modal com os agentes publicados) e a lista de agentes sem o indicador de vagas.
// Upp: aba "Catálogo" do perfil "Atendimento geral" (publicado no catálogo, perfil de demonstração).
import { join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, acessoLiberado, clienteApi, linkDeEntrada, PASTA_EVIDENCIAS, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'catalogo');

/**
 * Sessão de cada conta, guardada depois da primeira entrada pelo link. A entrada pela tela /entrar passa pelo limite da API (10 por minuto
 * por endereço); com --repeat-each, entrar a cada repetição batia no limite (429) e a tela mostrava "Acesso indisponível". Agora cada
 * conta entra uma vez por processo de teste e as repetições seguintes reaproveitam os cookies (equivalente ao storageState do Playwright).
 */
const sessoes = new Map<string, Awaited<ReturnType<BrowserContext['storageState']>>>();

async function entrarUmaVez(page: Page, chave: string, link: string, aguardar: () => Promise<void>): Promise<void> {
  const salva = sessoes.get(chave);
  if (salva) {
    await page.context().addCookies(salva.cookies);
    return;
  }
  await page.goto(link);
  await aguardar();
  sessoes.set(chave, await page.context().storageState());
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
