// Jornada inteira do cliente, só pela tela e em demonstração, com um modelo publicado do catálogo (SDR): escolher, personalizar, ligar a base,
// testar, revisar, publicar, ver o histórico e restaurar. Junta as entregas do lote 4 (22/12), que cada sessão testou em separado.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComoEmpresa, garantirEmpresaPublicada, irParaEtapa, observarHosts, PASTA_EVIDENCIAS, sufixo } from './ajudantes';
import { expect, test } from './fixtures';

/** Uma pergunta por card obrigatório, bem diferentes entre si: a busca da demonstração compara palavras. */
const FAQ = [
  ['Qual o prazo de entrega do plano Aurora?', 'O plano Aurora é entregue em 3 dias úteis.'],
  ['Vocês atendem em Santa Catarina?', 'Sim, atendemos todas as cidades catarinenses.'],
] as const;
let passo = 0;
async function foto(page: Page, nome: string) {
  passo += 1;
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  // E7.3: em nenhuma tela da jornada o cliente lê os nomes técnicos.
  expect(await page.locator('body').innerText()).not.toMatch(/\b(webhooks?|tokens?)\b/i);
  await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'jornada', `${String(passo).padStart(2, '0')}-${nome}.png`), fullPage: true });
}
const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
const salvo = (page: Page) => page.waitForResponse((r) => r.url().includes('/draft') && r.request().method() === 'PATCH' && r.ok());

async function publicar(page: Page, nota: string, revisao: string) {
  const botao = page.getByRole('button', { name: 'Publicar', exact: true });
  await expect(botao).toBeEnabled();
  await botao.click();
  const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
  await expect(modal.getByRole('heading', { name: 'Revise antes de publicar' })).toBeVisible();
  await expect(modal.getByText(revisao).first()).toBeVisible();
  await foto(page, `revisao-${nota}`);
  const campo = modal.getByRole('textbox', { name: /Nota da publicação/ });
  // O modal pode remontar logo depois de abrir (os avisos chegam depois).
  await expect(async () => {
    await campo.fill(nota);
    await expect(campo).toHaveValue(nota, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await expect(modal).toBeHidden({ timeout: 30_000 });
}

test('do catálogo à restauração, só pela tela', async ({ page, context }) => {
  test.setTimeout(240_000);
  // Empresa nova, já com os dados publicados: a jornada começa sem agente e sem base.
  const upp = await clienteApi('upp');
  const empresa = randomUUID();
  expect((await upp.post('/tenants', { company: empresa, nome: `E2E Jornada ${sufixo()}` })).status).toBeLessThan(300);
  expect((await upp.patch(`/tenants/${empresa}/acesso`, { acessoHabilitado: true })).status).toBeLessThan(300);
  const api = await clienteApiDaEmpresa(empresa);
  await garantirEmpresaPublicada(api);
  await entrarComoEmpresa(context, empresa);
  await page.setViewportSize({ width: 1440, height: 900 });
  const hosts = observarHosts(page);

  await test.step('escolher no catálogo', async () => {
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
    const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
    await modal.getByRole('radio', { name: /^SDR/ }).check({ force: true });
    await modal.getByRole('textbox', { name: /Nome do agente/ }).fill('Bia da Jornada');
    await foto(page, 'catalogo');
    await modal.getByRole('button', { name: 'Criar agente' }).click();
    await expect(page).toHaveURL(/\/agentes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Bia da Jornada' })).toBeVisible();
  });
  const id = page.url().split('/').pop()!;
  const detalhe = async () => (await api.get(`/agents/${id}`)).corpo;

  await test.step('personalizar: objetivo, tom e saudação', async () => {
    await irParaEtapa(page, 'Como o seu agente se apresenta');
    const gravou = salvo(page);
    await page.getByRole('textbox', { name: /Saudação/ }).fill('Olá! Eu sou a Bia, da Jornada.');
    await gravou;
    await foto(page, 'tom-e-identidade');
  });

  await test.step('ligar a base, pelos cards obrigatórios', async () => {
    await irParaEtapa(page, 'Conhecimento');
    const obrigatorios = page.locator('[id^="card-base-"]').filter({ hasText: 'Obrigatório' });
    await expect(obrigatorios.first()).toBeVisible();
    const total = await obrigatorios.count();
    for (let i = 0; i < total; i++) {
      await obrigatorios.nth(i).getByRole('button', { name: /^Adicionar resposta/ }).click();
      const modal = page.getByRole('dialog');
      await modal.getByRole('textbox', { name: /^Pergunta/ }).fill(FAQ[i % FAQ.length][0]);
      await modal.getByRole('textbox', { name: /^Resposta/ }).fill(FAQ[i % FAQ.length][1]);
      await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
      await expect(modal).toBeHidden({ timeout: 30_000 });
      await expect(obrigatorios.nth(i)).not.toContainText('Falta preencher', { timeout: 30_000 });
    }
    expect((await detalhe()).conhecimento.vinculos).toHaveLength(1);
    await foto(page, 'conhecimento');
  });

  await test.step('horário da equipe e habilidades', async () => {
    await irParaEtapa(page, 'Horário da equipe');
    const gravou = salvo(page);
    await page.getByRole('button', { name: /Usar segunda a sexta/ }).click();
    await gravou;
    await foto(page, 'horario');
    await irParaEtapa(page, 'Habilidades');
    await expect(page.getByText('Quando o agente usa:').first()).toBeVisible();
    await foto(page, 'habilidades');
  });

  await test.step('testar: a resposta vem da base', async () => {
    const testar = page.getByRole('button', { name: 'Testar', exact: true });
    if (await testar.count()) await testar.click();
    const chat = page.getByRole('region', { name: 'Chat de teste' });
    await chat.getByRole('textbox', { name: 'Mensagem para o agente' }).fill(FAQ[0][0]);
    await chat.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect(chat.getByRole('log', { name: 'Conversa de teste' })).toContainText(FAQ[0][1], { timeout: 30_000 });
    await foto(page, 'teste');
  });

  await test.step('revisar e publicar a versão 1', async () => {
    await publicar(page, 'primeira', 'Esta é a primeira publicação. Confira o que o agente vai usar.');
    await expect.poll(async () => (await detalhe()).versaoPublicada?.numero).toBe(1);
  });

  await test.step('mudar, ver o rascunho no histórico e publicar a versão 2', async () => {
    await etapa(page, /Tom e identidade/).click();
    const gravou = salvo(page);
    await page.getByRole('textbox', { name: /Saudação/ }).fill('Oi! Segunda saudação.');
    await gravou;
    await page.goto(`/agentes/${id}/versoes`);
    await expect(page.getByRole('listitem').filter({ hasText: 'Não publicado' })).toContainText('Mudou: Tom e identidade');
    await foto(page, 'historico-com-rascunho');
    await page.getByRole('link', { name: 'Abrir o editor' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bia da Jornada' })).toBeVisible();
    await publicar(page, 'segunda', 'Oi! Segunda saudação.');
    await expect.poll(async () => (await detalhe()).versaoPublicada?.numero).toBe(2);
  });

  await test.step('histórico: o que mudou, e restaurar a versão 1', async () => {
    await page.goto(`/agentes/${id}/versoes`);
    const versao = (n: number) => page.getByRole('listitem').filter({ hasText: `Versão ${n}` });
    await expect(versao(1)).toContainText('Primeira publicação');
    await expect(versao(2)).toContainText('Mudou: Tom e identidade');
    await versao(2).getByRole('button', { name: 'Ver o que mudou na versão 2' }).click();
    const comparar = page.getByRole('dialog', { name: 'Versão 1 comparada com a versão 2' });
    await expect(comparar).toContainText('Olá! Eu sou a Bia, da Jornada.');
    await expect(comparar).toContainText('Oi! Segunda saudação.');
    await foto(page, 'o-que-mudou');
    await comparar.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await versao(1).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Restaurar para o rascunho' }).click();
    await expect.poll(async () => (await detalhe()).config.identidade.saudacao).toBe('Olá! Eu sou a Bia, da Jornada.');
    expect((await detalhe()).versaoPublicada.numero).toBe(2);
    await foto(page, 'restaurado');
  });

  await test.step('lista: o cartão mostra só o que pede ação', async () => {
    await page.goto('/agentes');
    const cartao = page.locator('article.u-item-card').filter({ hasText: 'Bia da Jornada' });
    for (const aviso of ['Há alterações que ainda não foram publicadas.', 'Falta ligar ao Uppchannel', 'As respostas não chegam: falta a chave de acesso do Uppchannel.']) await expect(cartao).toContainText(aviso);
    await foto(page, 'lista');
  });

  // Nada sai da máquina durante a jornada.
  expect([...hosts].filter((h) => !/^(localhost|127\.0\.0\.1)(:|$)/.test(h))).toEqual([]);
});
