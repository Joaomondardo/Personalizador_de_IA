// TOM-2 (DEV-362): na etapa Tom fica só o estilo de tom. "Formato das respostas", "Exemplo de resposta" e "Notas sobre o tom" saíram
// da configuração (João, 18/12) e não aparecem no editor do cliente nem na tela de perfis da Upp. A tela nova do tom é o TOM-4.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, limparSobrasE2E, linkDeEntrada, PASTA_EVIDENCIAS, sufixo, vagasLivres, type ClienteApi } from './ajudantes';

// "Exemplo de resposta" voltou no TOM-4 só como leitura (o exemplo de cada tom): o que não pode existir é o campo livre.
const REMOVIDOS = [/Formato das respostas/, /Exemplo de tom/, /Notas sobre o tom/];

async function semCamposRemovidos(page: Page) {
  for (const texto of REMOVIDOS) await expect(page.getByText(texto)).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Exemplo de resposta/ })).toHaveCount(0);
}

test.describe.configure({ mode: 'serial' });

test.describe('TOM-2: só o estilo de tom', () => {
  let api: ClienteApi;
  let agenteId: string | undefined;

  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
  });

  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    await limparSobrasE2E(api);
  });

  test('cliente: a etapa Tom mostra só o estilo de tom', async ({ page }) => {
    test.skip((await vagasLivres(api)) < 1, 'A Demo Alfa nao tem vaga livre de agente (limite 3).');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(linkDeEntrada('alfa', { pessoaId: 'e2e-tom', pessoaNome: 'Pessoa do Tom' }));
    await aguardarCasca(page);
    const nome = `E2E tom ${sufixo()}`;
    agenteId = (await criarAgenteRascunho(api, nome)).id;
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Tom/ }).click();
    await expect(page.getByRole('group', { name: 'Estilo de tom' })).toBeVisible();
    await semCamposRemovidos(page);
    await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'tom2-cliente-etapa-tom.png'), fullPage: true });
  });

  test('Upp: perfis sem os três campos em permissões, limites e valores padrão', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
    await expect(page).toHaveURL(/\/upp\/empresas$/);
    await page.goto('/upp/perfis');
    await aguardarCasca(page);
    await page.getByRole('link', { name: 'Atendimento geral' }).first().click();
    const abas = page.getByRole('tablist');
    await expect(abas).toBeVisible();
    for (const aba of [/^Permissões/, /^Limites/, /^Valores padrão/]) {
      await abas.getByRole('tab', { name: aba }).click();
      await expect(page.getByRole('tabpanel')).toBeVisible();
      await semCamposRemovidos(page);
    }
    await expect(page.getByText('Estilo de tom').first()).toBeVisible();
    await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'tom2-upp-perfil-valores-padrao.png'), fullPage: true });
  });
});
