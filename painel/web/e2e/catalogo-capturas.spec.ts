// E1.1, E1.2 e E7.1: telas do catálogo de agentes, com capturas para a revisão do PR #4 (Downloads/etapa4-capturas/catalogo).
// Cliente: "Escolher no catálogo" (modal com os agentes publicados) e a lista de agentes sem o indicador de vagas.
// Upp: aba "Catálogo" do perfil "Atendimento geral" (publicado no catálogo, perfil de demonstração).
import { join } from 'node:path';
import { expect, test } from './fixtures';
import { aguardarCasca, acessoLiberado, clienteApi, linkDeEntrada, PASTA_EVIDENCIAS, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'catalogo');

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
    await page.goto(linkDeEntrada('alfa', { pessoaId: 'e2e-catalogo', pessoaNome: 'Pessoa do Catálogo' }));
    await aguardarCasca(page);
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
    await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
    await expect(page).toHaveURL(/\/upp\/empresas$/);
    await page.goto('/upp/perfis');
    await aguardarCasca(page);
    await page.getByRole('link', { name: 'Atendimento geral' }).first().click();
    const abas = page.getByRole('tablist');
    await abas.getByRole('tab', { name: /^Catálogo/ }).click();
    await expect(page.getByRole('tabpanel')).toBeVisible();
    await page.screenshot({ path: join(PASTA, 'upp-perfil-aba-catalogo.png'), fullPage: true });
  });
});
