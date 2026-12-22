// DEV-361, entrega 7: quadro "Registro" na aba "Dados da empresa" da área da Upp. O nome da pessoa só aparece ali; o cliente lê "Equipe Upp".
// Cria uma empresa nova por execução. Sem IA.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComo, entrarComoEmpresa, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const empresa = { id: randomUUID(), nome: `E2E Registro ${sufixo()}` };
let upp: ClienteApi;
let pessoa: string;

const quadro = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Registro', exact: true }) });
const linhas = (page: Page) => quadro(page).getByRole('listitem');

async function salvar(api: ClienteApi, rota: string, campos: Record<string, string>) {
  const { rascunho } = (await api.get(rota)).corpo;
  const r = await api.patch(rota, { revisaoBase: rascunho.revisao, ...campos });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}

// O 2º e o 3º teste usam o que o 1º gravou.
test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  upp = await clienteApi('upp');
  const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
  expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
  await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
  // O nome do registro é o do cadastro em "Administradores da Upp", não o que veio no link de entrada.
  const doLink = (await upp.get('/auth/sessao')).corpo.pessoa;
  pessoa = (await upp.get('/upp-admins')).corpo.itens.find((i: { pessoaId: string }) => i.pessoaId === doLink.id)?.pessoaRotulo;
  expect(pessoa).toBeTruthy();
});

async function abrirAba(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/upp/empresas/${empresa.id}`);
  await aguardarCasca(page);
  await page.getByRole('tab', { name: 'Dados da empresa' }).click();
  await expect(quadro(page)).toBeVisible();
}

test('o quadro começa vazio, junta as edições seguidas da mesma pessoa, mostra quem fez e de onde, e se atualiza ao publicar', async ({ page, context }) => {
  await entrarComo(context, 'upp');
  await abrirAba(page);
  await expect(quadro(page).getByText('Nenhuma ação registrada')).toBeVisible();

  const gestor = await clienteApiDaEmpresa(empresa.id);
  await salvar(gestor, '/tenants/atual/empresa', { setor: 'Segredo do setor' });
  const rota = `/tenants/${empresa.id}/empresa`;
  await salvar(upp, rota, { razaoSocial: 'E2E Registro Ltda' });
  await salvar(upp, rota, { nomeFantasia: 'E2E Registro' });
  await salvar(upp, rota, { cnpj: '11222333000181' });
  await page.reload();
  await abrirAba(page);
  await expect(linhas(page)).toHaveCount(2);
  await expect(linhas(page).nth(0)).toContainText('Editou o rascunho (3 alterações)');
  await expect(linhas(page).nth(0)).toContainText(pessoa);
  await expect(linhas(page).nth(0)).toContainText('Equipe Upp');
  await expect(linhas(page).nth(0)).toContainText('CNPJ');
  await expect(linhas(page).nth(1)).toContainText('Cliente');
  await expect(quadro(page)).not.toContainText('Segredo do setor');

  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Nota da publicação').fill('Nota do teste');
  await modal.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(linhas(page).nth(0)).toContainText('Publicou a versão 1');
  await expect(quadro(page)).not.toContainText('Nota do teste');
  await quadro(page).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'registro-da-upp.png') });
});

test('com muitas linhas, "Carregar mais" traz as anteriores', async ({ page, context }) => {
  // Alterna quem edita, para as linhas não se juntarem.
  const gestor = await clienteApiDaEmpresa(empresa.id);
  for (let i = 0; i < 14; i++) {
    await salvar(gestor, '/tenants/atual/empresa', { setor: `Setor ${i}` });
    await salvar(upp, `/tenants/${empresa.id}/empresa`, { publicoAlvo: `Público ${i}` });
  }
  await entrarComo(context, 'upp');
  await abrirAba(page);
  await expect(linhas(page)).toHaveCount(25);
  await quadro(page).getByRole('button', { name: 'Carregar mais' }).click();
  await expect(linhas(page)).toHaveCount(31);
  await expect(quadro(page).getByRole('button', { name: 'Carregar mais' })).toHaveCount(0);
});

test('o cliente não vê o quadro nem o nome da pessoa: só "Equipe Upp"', async ({ page, context }) => {
  await entrarComoEmpresa(context, empresa.id);
  await page.goto('/empresa');
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { name: 'Histórico de versões' })).toBeVisible();
  await expect(page.getByText('Equipe Upp').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Registro', exact: true })).toHaveCount(0);
  await expect(page.getByText(pessoa)).toHaveCount(0);
});
