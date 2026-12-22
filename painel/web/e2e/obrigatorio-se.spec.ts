// PR T2, "obrigatório se" (G13, opção (a)): a condição guardada no catálogo decide se o item é obrigatório. A resposta trocada no passo 2
// muda o nível do card e as pendências sem recarregar a página (B5). Condição verdadeira e item vazio: pendência que bloqueia a publicação.
// Os textos conferidos aqui foram aprovados pelo João em 21/12 (validacao-publicacao.ts).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

const JUROS = 'Pode informar as regras de juros, multa e parcelamento?';
const CARD_JUROS = 'Regras de juros, multa e parcelamento';
const FORA_DA_AREA = 'E quem é de fora da área que vocês atendem?';
const INDICAR_SITE = 'Indicar o site ou a loja online';
const OUTRA_OPCAO = 'Passar para o vendedor mesmo assim';
const MSG_SITE = 'Este objetivo precisa do site da empresa. Preencha o Site em "Sobre a empresa" antes de publicar.';

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
});
test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
});
test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

async function novoAgente(page: Page, modelo: string): Promise<string> {
  const perfil = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === modelo);
  expect(perfil, `${modelo} no catálogo da conta`).toBeTruthy();
  const r = await api.post('/agents', { perfilId: perfil.id, nome: `E2E obrigatório se ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id as string);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${r.corpo.id}`);
  await aguardarCasca(page);
  return r.corpo.id as string;
}

const salvou = (page: Page, id: string) => page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());
const etapa = (page: Page, nome: string) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: new RegExp(`^${nome}`) });

async function responder(page: Page, id: string, pergunta: string, opcao: string) {
  const radio = page.getByRole('group', { name: pergunta }).getByRole('radio', { name: opcao, exact: true });
  if (await radio.isChecked()) return;
  const s = salvou(page, id);
  await radio.check({ force: true });
  await s;
}

/** Pendências de publicação de um código, como `/validation` devolve agora. */
async function pendencias(id: string, codigo: string): Promise<Array<{ referencia?: string; bloqueia?: string }>> {
  const v = (await api.get(`/agents/${id}/validation`)).corpo;
  return (v.etapas as Array<{ pendencias: Array<{ codigo: string; referencia?: string; bloqueia?: string }> }>).flatMap((e) => e.pendencias.filter((p) => p.codigo === codigo));
}

test('Financeiro: "Sim" no juros deixa o card obrigatório e trava a publicação; "Não" destrava, sem recarregar', async ({ page }) => {
  const id = await novoAgente(page, 'Financeiro');
  await irParaEtapa(page, 'Conhecimento');
  const card = page.locator('#card-base-cobranca-negociacao');
  await expect(card.getByText(CARD_JUROS, { exact: true })).toBeVisible();

  // Passo 2: "Sim" na pergunta do juros.
  await etapa(page, 'Objetivo').click();
  await responder(page, id, JUROS, 'Sim');
  await expect.poll(async () => (await pendencias(id, 'CARD_BASE_OBRIGATORIO')).filter((p) => p.referencia === 'cobranca-negociacao')).toEqual([
    expect.objectContaining({ referencia: 'cobranca-negociacao', bloqueia: 'publicacao', mensagem: expect.stringContaining(`porque a resposta de "${JUROS}" é "Sim"`) }),
  ]);
  expect((await api.get(`/agents/${id}/validation`)).corpo.podePublicar).toBe(false);
  await etapa(page, 'Conhecimento').click();
  await expect(card.getByText('Obrigatório', { exact: true })).toBeVisible();

  // Troca para "Não": o card volta a recomendado e a pendência dele some.
  await etapa(page, 'Objetivo').click();
  await responder(page, id, JUROS, 'Não');
  await expect.poll(async () => (await pendencias(id, 'CARD_BASE_OBRIGATORIO')).filter((p) => p.referencia === 'cobranca-negociacao')).toEqual([]);
  await etapa(page, 'Conhecimento').click();
  await expect(card.getByText('Recomendado', { exact: true })).toBeVisible();
  await expect(card.getByText('Obrigatório', { exact: true })).toHaveCount(0);
});

test('SDR: "Indicar o site" com a empresa sem site trava a publicação e diz o motivo; outra resposta destrava, sem recarregar', async ({ page }) => {
  const empresa = (await api.get('/tenants/atual/empresa')).corpo as { rascunho?: { dados?: { canais?: { site?: string } | null } } };
  expect(empresa.rascunho?.dados?.canais?.site ?? '', 'a Demo Alfa está sem site (pré-condição do teste)').toBe('');
  const id = await novoAgente(page, 'SDR');
  await irParaEtapa(page, 'Conhecimento');
  const aviso = page.getByText(MSG_SITE, { exact: true });

  await etapa(page, 'Objetivo').click();
  await responder(page, id, FORA_DA_AREA, INDICAR_SITE);
  await expect.poll(async () => (await pendencias(id, 'EXIGENCIA_DO_OBJETIVO')).filter((p) => p.referencia === 'empresa.site')).toEqual([
    expect.objectContaining({ referencia: 'empresa.site', bloqueia: 'publicacao' }),
  ]);
  await etapa(page, 'Conhecimento').click();
  await expect(aviso).toBeVisible();

  await etapa(page, 'Objetivo').click();
  await responder(page, id, FORA_DA_AREA, OUTRA_OPCAO);
  await expect.poll(async () => (await pendencias(id, 'EXIGENCIA_DO_OBJETIVO')).filter((p) => p.referencia === 'empresa.site')).toEqual([]);
  await etapa(page, 'Conhecimento').click();
  await expect(aviso).toHaveCount(0);
});

test('Área da Upp: tirar a pergunta que um card usa abre a aba Catálogo, onde o erro aparece', async ({ context, page }) => {
  const upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Financeiro');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const copia = { ...base, nome: `ZZ E2E card com condição ${sufixo()}`, situacaoCatalogo: 'RASCUNHO' };
  const criado = await upp.post('/profiles', copia);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  try {
    await entrarComo(context, 'upp');
    await page.goto(`/upp/perfis/${criado.corpo.id}`);
    await aguardarCasca(page);
    const catalogo = page.getByRole('tab', { name: /^Catálogo/ });
    await catalogo.click();
    const n = (copia.objetivos[0].perguntas as Array<{ texto: string }>).findIndex((p) => p.texto === JUROS) + 1;
    await page.getByRole('button', { name: `Remover pergunta ${n}`, exact: true }).first().click();
    await page.getByRole('tab', { name: /^Geral/ }).click();
    const resposta = page.waitForResponse((r) => r.url().endsWith(`/profiles/${criado.corpo.id}`) && r.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    const recusa = await resposta;
    expect(recusa.status()).toBe(400);
    const campo = ((await recusa.json()).campos as Array<{ campo: string; mensagem: string }>).find((c) => c.campo.startsWith('cardsBase'));
    expect(campo).toBeTruthy();
    await expect(catalogo).toHaveAttribute('aria-selected', 'true');
    await expect(catalogo).toContainText('1');
    await expect(page.getByRole('tabpanel').getByText(campo!.mensagem)).toBeVisible();
  } finally {
    await upp.put(`/profiles/${criado.corpo.id}`, { ...copia, ativo: false });
  }
});
