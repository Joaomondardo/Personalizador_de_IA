// DEV-361, entrega 11 (seção 8.1): no topo do editor, de que lado veio a última alteração do rascunho, sem nome de pessoa.
// Os textos conferidos foram aprovados pelo João em 21/12.
import type { Page } from '@playwright/test';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, criarAgenteRascunho, entrarComo, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

let api: ClienteApi;
let id: string;

const linha = (page: Page) => page.getByText(/^Última alteração:/);
async function abrir(page: Page) {
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
}

test.beforeEach(async ({ context }) => {
  api = await clienteApi('alfa');
  id = (await criarAgenteRascunho(api, `E2E última alteração ${sufixo()}`)).id;
  await entrarComo(context, 'alfa');
});
test.afterEach(async () => arquivarAgente(api, id));

test('a Upp mexeu por último: "Equipe Upp"; o cliente salva na tela e a linha passa a "Cliente"', async ({ page }) => {
  const upp = await clienteApi('upp');
  const { revisaoRascunho } = (await api.get(`/agents/${id}`)).corpo;
  const r = await upp.patch(`/tenants/${COMPANY.alfa}/agents/${id}/draft`, { patch: { 'regras.cliente': ['Não prometer prazo'] }, revisaoBase: revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  await abrir(page);
  await expect(linha(page)).toHaveText(/^Última alteração: Equipe Upp, hoje às \d{2}:\d{2}$/);
  await irParaEtapa(page, 'Como o seu agente se apresenta');
  await page.getByRole('radio', { name: /Formal/ }).check({ force: true });
  await expect(linha(page)).toHaveText(/^Última alteração: Cliente, hoje às \d{2}:\d{2}$/);
});

for (const [caso, em, texto] of [
  ['ontem, perto da meia-noite', new Date(2026, 11, 21, 23, 59), 'ontem às 23:59'],
  ['antes de ontem', new Date(2026, 11, 20, 8, 5), 'em 20/12/2026 às 08:05'],
] as const) {
  test(`a data de ${caso}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 22, 0, 10));
    await page.route(`**/api/agents/${id}`, async (rota) => {
      const resposta = await rota.fetch();
      await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), ultimaAlteracao: { origem: 'CLIENTE', em: em.toISOString() } } });
    });
    await abrir(page);
    await expect(linha(page)).toHaveText(`Última alteração: Cliente, ${texto}`);
  });
}
