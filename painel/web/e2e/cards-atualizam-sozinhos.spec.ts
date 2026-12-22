// Cards da base no editor: quando a resposta adicionada termina de processar, o card muda sozinho, sem recarregar a página.
// A resposta dada pelo card já vale no rascunho deste agente (DEV-363, E3.1). O clique em "Usar a revisão N" continua necessário para o que mudou
// pela tela da base, e quando a base ou o rascunho mudaram por outro caminho antes da resposta.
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

test('o card muda sozinho quando a resposta fica pronta; a resposta do card já vale no rascunho, sem mexer no outro agente', async ({ page, context }) => {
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

  // Outro agente na mesma base: não pode mudar de revisão por causa das respostas dadas neste.
  const outroId = (await api.post('/agents', { perfilId: suporte.id, nome: 'E2E Outro da mesma base' })).corpo.id as string;
  const doOutro = (await api.get(`/agents/${outroId}`)).corpo.revisaoRascunho;
  expect((await api.put(`/agents/${outroId}/knowledge`, { vinculos: [{ baseId: fixada.baseId }], revisaoBase: doOutro })).status).toBe(200);

  // Segunda resposta: o rascunho passa a usar a revisão que ela criou, sem clique.
  const usar = page.getByRole('button', { name: /^Usar a revisão/ });
  await responder(page, 1, 'Segunda pergunta?');
  await expect(cards.nth(1).getByText('Com conteúdo')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Todos os cards obrigatórios têm conteúdo.')).toBeVisible();
  await expect(usar).toHaveCount(0);
  const adotada = await vinculo();
  expect(adotada).toMatchObject({ situacao: 'OK' });
  expect(adotada.revisaoId).not.toBe(fixada.revisaoId);
  expect((await api.get(`/agents/${outroId}`)).corpo.conhecimento.vinculos[0]).toMatchObject({ revisaoId: fixada.revisaoId, situacao: 'REVISAO_NOVA' });

  // Duas respostas seguidas, sem esperar o processamento: as duas valem.
  await responder(page, 0, 'Terceira pergunta?');
  await responder(page, 1, 'Quarta pergunta?');
  await expect.poll(async () => { const v = await vinculo(); return v.situacao === 'OK' && v.revisaoId !== adotada.revisaoId; }).toBe(true);
  await expect(usar).toHaveCount(0);

  // Mudança feita pela tela da base (aqui, pela mesma rota): o clique continua necessário, e a resposta seguinte não o dispensa.
  const antes = await vinculo();
  expect((await api.post(`/knowledge-bases/${antes.baseId}/items/faq`, { pergunta: 'Pela tela da base?', resposta: 'Sim.' })).status).toBe(202);
  await expect(usar).toBeVisible({ timeout: 10_000 });
  await responder(page, 1, 'Quinta pergunta?');
  await page.waitForTimeout(1500); // o aviso de item pronto chega e a tela se atualiza: nada pode mudar de revisão sozinho
  expect(await vinculo()).toMatchObject({ revisaoId: antes.revisaoId, situacao: 'REVISAO_NOVA' });
  await usar.click();
  await expect(page.getByText('Em dia')).toBeVisible();
  expect((await vinculo()).situacao).toBe('OK');
});

test('a base mudou sem a tela saber, ou outra pessoa editou o agente: a resposta não adota a revisão', async ({ page, context }) => {
  const upp = await clienteApi('upp');
  const empresa = randomUUID();
  expect((await upp.post('/tenants', { company: empresa, nome: `E2E Cards ao mesmo tempo ${sufixo()}` })).status).toBeLessThan(300);
  expect((await upp.patch(`/tenants/${empresa}/acesso`, { acessoHabilitado: true })).status).toBeLessThan(300);
  const api: ClienteApi = await clienteApiDaEmpresa(empresa);
  const suporte = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Suporte');
  const agenteId = (await api.post('/agents', { perfilId: suporte.id, nome: 'E2E Ao mesmo tempo' })).corpo.id as string;
  const vinculo = async () => (await api.get(`/agents/${agenteId}`)).corpo.conhecimento.vinculos[0] as { baseId: string; revisaoId: string; situacao: string };
  // Sem tempo real: a tela fica com o que leu ao abrir, como numa conexão que caiu.
  await page.route(/\/api\/eventos|\/eventos(\?|$)/, (r) => r.abort());
  await entrarComoEmpresa(context, empresa);
  await page.goto(`/agentes/${agenteId}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Conhecimento');
  await responder(page, 0, 'Primeira pergunta?');
  await expect.poll(async () => (await api.get(`/agents/${agenteId}`)).corpo.conhecimento.vinculos.length).toBe(1);
  await expect(page.getByText('Em dia')).toBeVisible();
  const fixada = await vinculo();

  // Entrou outra revisão na base entre a leitura e a resposta.
  expect((await api.post(`/knowledge-bases/${fixada.baseId}/items/faq`, { pergunta: 'De outra pessoa?', resposta: 'Sim.' })).status).toBe(202);
  await responder(page, 1, 'Segunda pergunta?');
  const usar = page.getByRole('button', { name: /^Usar a revisão/ });
  await expect(usar).toBeVisible();
  expect(await vinculo()).toMatchObject({ revisaoId: fixada.revisaoId, situacao: 'REVISAO_NOVA' });
  await usar.click();
  await expect(page.getByText('Em dia')).toBeVisible(); // o botão troca de nome enquanto grava: o selo é que diz que terminou

  // Outra pessoa editou o agente: a resposta fica salva na base e o rascunho dela não é sobrescrito.
  const emDia = await vinculo();
  const det = (await api.get(`/agents/${agenteId}`)).corpo;
  expect((await api.patch(`/agents/${agenteId}/draft`, { patch: { 'identidade.nome': 'Nome de outra pessoa' }, revisaoBase: det.revisaoRascunho })).status).toBe(200);
  await responder(page, 1, 'Terceira pergunta?');
  await expect(page.getByText('Este agente foi alterado por outra pessoa', { exact: true })).toBeVisible();
  const depois = (await api.get(`/agents/${agenteId}`)).corpo;
  expect(depois.nome).toBe('Nome de outra pessoa');
  expect(depois.conhecimento.vinculos[0].revisaoId).toBe(emDia.revisaoId);
});
