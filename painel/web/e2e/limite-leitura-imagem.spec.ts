// Leitura de imagem com a chave da Upp (Joao, 21/12/2026): o administrador muda o limite diario na aba "Acesso" e o envio avisa o cliente
// sem falar de chave. A empresa e criada aqui, para nao mexer nas de demonstracao.
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, entrarComo, sufixo } from './ajudantes';

test('administrador muda o limite de leitura na aba Acesso; zero desliga e valor invalido nao salva', async ({ page, context }) => {
  const api = await clienteApi('upp');
  const id = randomUUID();
  const criada = await api.post('/tenants', { company: id, nome: `E2E Leitura ${sufixo()}` });
  expect(criada.status).toBe(201);
  await entrarComo(context, 'upp');
  await page.goto(`/upp/empresas/${id}`);
  await aguardarCasca(page);
  const campo = page.getByLabel('Páginas por dia');
  const salvar = page.locator('form', { has: campo }).getByRole('button', { name: 'Salvar' });
  await expect(campo).toHaveValue('100');
  await expect(salvar).toBeDisabled();

  await campo.fill('-3');
  await salvar.click();
  await expect(page.getByText('Informe um número inteiro de 0 a 10.000.')).toBeVisible();

  await campo.fill('0');
  await salvar.click();
  await expect(page.getByText('Leitura de imagens desligada para esta empresa.')).toBeVisible();
  await page.reload();
  await aguardarCasca(page);
  await expect(campo).toHaveValue('0');
  expect((await api.get(`/tenants/${id}`)).corpo).toMatchObject({ limitePaginasVisao: 0 });
});

test('a tela de envio avisa da leitura por IA sem citar chave', async ({ page, context }) => {
  const api = await clienteApi('alfa');
  const base = (await api.post('/knowledge-bases', { nome: `E2E Leitura ${sufixo()}`, descricao: '', tipo: 'DOCUMENTOS' })).corpo;
  await entrarComo(context, 'alfa');
  await page.goto(`/bases/${base.id}`);
  await aguardarCasca(page);
  await page.getByRole('button', { name: /documento/i }).first().click();
  await expect(page.getByRole('dialog').getByText('Imagens e PDF escaneado são lidos por IA. Evite enviar dados pessoais sensíveis.')).toBeVisible();
  await expect(page.getByRole('dialog').getByText(/chave/i)).toHaveCount(0);
  await api.post(`/knowledge-bases/${base.id}/archive`, {});
});
