// Cards da base no editor: quando a resposta adicionada termina de processar, o card muda sozinho, sem recarregar a página.
// A regra da revisão fixada continua: da segunda resposta em diante, o conteúdo novo só conta depois de "Usar a revisão mais recente".
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComoEmpresa, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

const cardsObrigatorios = (page: Page) => page.locator('[id^="card-base-"]').filter({ hasText: 'Obrigatório' });

async function responder(page: Page, indice: number, pergunta: string) {
  await cardsObrigatorios(page).nth(indice).getByRole('button', { name: /^Adicionar resposta/ }).click();
  const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
  await modal.getByRole('textbox', { name: /^Pergunta/ }).fill(pergunta);
  await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Resposta de teste.');
  await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(modal).toBeHidden();
}

test('o card muda sozinho quando a resposta fica pronta; a revisão da base continua fixada', async ({ page, context }) => {
  const upp = await clienteApi('upp');
  const empresa = randomUUID();
  expect((await upp.post('/tenants', { company: empresa, nome: `E2E Cards sozinhos ${sufixo()}` })).status).toBeLessThan(300);
  expect((await upp.patch(`/tenants/${empresa}/acesso`, { acessoHabilitado: true })).status).toBeLessThan(300);
  const api: ClienteApi = await clienteApiDaEmpresa(empresa);
  const suporte = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Suporte');
  expect(suporte, 'agente "Suporte" do catálogo do seed').toBeTruthy();
  const agenteId = (await api.post('/agents', { perfilId: suporte.id, nome: 'E2E Cards sozinhos' })).corpo.id as string;
  const vinculo = async () => (await api.get(`/agents/${agenteId}`)).corpo.conhecimento.vinculos[0] as { baseId: string; revisaoId: string; situacao: string };

  await entrarComoEmpresa(context, empresa);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${agenteId}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Conhecimento');
  const cards = cardsObrigatorios(page);
  await expect(cards).toHaveCount(2);
  await expect(page.getByText('0 de 2 cards obrigatórios com conteúdo.')).toBeVisible();

  // Primeira resposta: a base nasce junto. O card muda sem recarregar e a pessoa continua na mesma etapa.
  await responder(page, 0, 'Primeira pergunta?');
  await expect(page.getByText(/Criamos a base "Informações de .+" para este agente\./)).toBeVisible();
  await expect(cards.nth(0).getByText('Com conteúdo')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('1 de 2 cards obrigatórios com conteúdo.')).toBeVisible();
  await expect(page.locator('#titulo-etapa')).toHaveText('Conhecimento');
  const fixada = await vinculo();
  expect(fixada.situacao).toBe('OK');

  // Segunda resposta: a base ganha revisão nova. O agente fica na revisão fixada e o card só conta depois do clique.
  await responder(page, 1, 'Segunda pergunta?');
  const usar = page.getByRole('button', { name: 'Usar a revisão mais recente' });
  await expect(usar).toBeVisible();
  await expect.poll(async () => (await api.get(`/knowledge-bases/${fixada.baseId}`)).corpo.itens.every((i: { status: string }) => i.status === 'PRONTO')).toBe(true);
  await page.waitForTimeout(1500); // o aviso de item pronto chega e a tela se atualiza: nada pode mudar de revisão sozinho
  expect(await vinculo()).toMatchObject({ revisaoId: fixada.revisaoId, situacao: 'REVISAO_NOVA' });
  await expect(cards.nth(1).getByText('Falta preencher')).toBeVisible();
  await expect(cards.nth(0).getByText('Com conteúdo')).toBeVisible();
  await usar.click();
  await expect(cards.nth(1).getByText('Com conteúdo')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Todos os cards obrigatórios têm conteúdo.')).toBeVisible();

  // Terceira resposta com o clique logo em seguida, sem esperar o processamento: o card não pode ficar para trás.
  await responder(page, 1, 'Terceira pergunta?');
  await usar.click();
  await expect(usar).toHaveCount(0);
  await expect(page.getByText('Todos os cards obrigatórios têm conteúdo.')).toBeVisible({ timeout: 10_000 });
});
