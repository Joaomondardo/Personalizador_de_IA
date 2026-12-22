// Esteira por agente (Ruda, 21/12): na etapa do objetivo (passo 2, G4), pergunta de várias opções com máximo, pergunta obrigatória (trava o
// "Próxima etapa" na criação e a publicação) e o risco da pergunta opcional no aviso "Estou ciente". O teste cria o próprio perfil de
// catálogo (como a Upp, pela API) para não depender do banco de desenvolvimento.
import type { Page } from '@playwright/test';
import { join } from 'node:path';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let upp: ClienteApi;
let definicao: Record<string, unknown>;
let perfilId = '';
const criados: string[] = [];

const MULTIPLA = 'O que ele descobre antes de passar adiante?';
const PRECO = 'Ele pode passar preço?';
const OPCIONAL = 'Quem vale a pena passar adiante?';
const RISCO = 'Sem isso, ele passa todo interessado adiante.';
const OPCOES = ['Cidade ou região', 'Produto de interesse', 'Para quando precisa', 'Pessoa ou empresa'];

const proxima = (page: Page) => page.getByRole('button', { name: 'Próxima etapa' });
const etapaAtual = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' }).locator('[aria-current="step"] .u-editor__etapa-nome');
const foto = (page: Page, nome: string) => page.locator('section.u-editor__cartao').screenshot({ path: join(PASTA_EVIDENCIAS, 'esteira-perguntas', `${nome}.png`) });
const salvou = (page: Page, id: string) => page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const { 'objetivo.descricao': _d, ...permissoes } = base.permissoes as Record<string, string>;
  definicao = {
    ...base,
    nome: `ZZ E2E esteira perguntas ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos: [
      {
        id: 'qualificar',
        titulo: 'Qualificar contatos',
        descricao: 'Entende o interesse.',
        exemplos: [],
        perguntas: [
          { id: 'passa-preco', texto: PRECO, tipo: 'sim_nao', obrigatoria: true, instrucaoSim: 'Pode.', instrucaoNao: 'Não pode.' },
          { id: 'o-que-descobre', texto: MULTIPLA, tipo: 'multipla', opcoes: OPCOES, maximo: 2, obrigatoria: true },
          { id: 'interessado-pronto', texto: OPCIONAL, tipo: 'texto', aviso: RISCO },
        ],
      },
    ],
    permissoes: { ...permissoes, 'objetivo.id': 'edicao', 'objetivo.respostas': 'edicao' },
    padroes: { ...base.padroes, objetivo: { id: null, respostas: {} } },
  };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  perfilId = criado.corpo.id;
  const liberado = await upp.put(`/profiles/${perfilId}/tenants`, { todasEmpresas: true, tenantIds: [] });
  expect(liberado.status, JSON.stringify(liberado.corpo)).toBe(200);
});

test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  if (perfilId) await upp.put(`/profiles/${perfilId}`, { ...definicao, ativo: false });
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

test('obrigatórias travam a etapa, a múltipla respeita o máximo e a opcional vazia pede o "Estou ciente"', async ({ page }) => {
  const r = await api.post('/agents', { perfilId, nome: `E2E esteira perguntas ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  const id = r.corpo.id as string;
  criados.push(id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  // Passo 1 ("Quem é o agente"): o nome veio da criação e nada trava; o objetivo e as perguntas ficam no passo 2 (G4).
  await expect(etapaAtual(page)).toHaveText('Quem é');
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');

  const objetivo = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio', { name: /Qualificar contatos/ });
  // Com um objetivo só e já marcado pela criação, o cartão de escolha não aparece (PR do objetivo único).
  await expect(page.getByRole('heading', { name: 'Perguntas sobre o objetivo' }).or(objetivo)).toBeVisible();
  if ((await objetivo.count()) > 0 && !(await objetivo.isChecked())) {
    const s = salvou(page, id);
    await objetivo.check({ force: true });
    await s;
  }

  // As obrigatórias sem resposta: pendência de publicação na etapa do objetivo, uma por pergunta, e o "Próxima etapa" não avança.
  await expect.poll(async () => {
    const v = (await api.get(`/agents/${id}/validation`)).corpo;
    return (v.etapas as Array<{ id: string; pendencias: Array<{ codigo: string; referencia?: string }> }>).flatMap((e) => e.pendencias.filter((p) => p.codigo === 'PERGUNTA_OBRIGATORIA').map((p) => `${e.id}:${p.referencia}`));
  }).toEqual(['objetivo:passa-preco', 'objetivo:o-que-descobre']);
  const multipla = page.getByRole('group', { name: MULTIPLA });
  await expect(multipla.getByRole('checkbox')).toHaveCount(OPCOES.length);
  await expect(multipla.getByText('Marque até 2 (0 de 2).')).toBeVisible();
  // QA de 21/12, achado 6: antes de tentar avançar, nenhuma pergunta aparece com erro (o * já diz qual é obrigatória).
  await expect(page.getByText('Responda esta pergunta. Ela é obrigatória para este agente.')).toHaveCount(0);
  await proxima(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Para continuar, resolva os 2 itens' })).toBeVisible();
  await expect(page.getByText('Responda esta pergunta. Ela é obrigatória para este agente.')).toHaveCount(2);
  await expect(etapaAtual(page)).toHaveText('Objetivo');
  await foto(page, '1-obrigatorias-sem-resposta');

  // Várias opções: marca 2; as outras ficam desabilitadas até desmarcar uma.
  for (const opcao of OPCOES.slice(0, 2)) {
    const s = salvou(page, id);
    await multipla.getByRole('checkbox', { name: opcao }).check({ force: true });
    await s;
  }
  await expect(multipla.getByRole('checkbox', { name: OPCOES[2] })).toBeDisabled();
  await expect(multipla.getByText('Marque até 2 (2 de 2).')).toBeVisible();
  const s = salvou(page, id);
  await page.getByRole('group', { name: PRECO }).getByRole('radio', { name: 'Não' }).check({ force: true });
  await s;
  await expect(page.getByText('Responda esta pergunta. Ela é obrigatória para este agente.')).toHaveCount(0);
  expect((await api.get(`/agents/${id}`)).corpo.config.objetivo.respostas).toEqual({ 'passa-preco': false, 'o-que-descobre': ['op-1', 'op-2'] }); // PR T1: a resposta guarda o id da opção

  // A opcional vazia com risco escrito pela Upp: aviso "Estou ciente" antes de seguir.
  await proxima(page).click();
  const aviso = page.getByRole('button', { name: 'Estou ciente' });
  await expect(aviso).toBeVisible();
  await expect(page.getByText(RISCO)).toBeVisible();
  await foto(page, '2-aviso-opcional');
  await aviso.click();
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Tom e identidade');

  // O prompt recebe as opções marcadas numa linha só.
  const v = (await api.get(`/agents/${id}/validation`)).corpo;
  expect((v.etapas as Array<{ pendencias: Array<{ codigo: string }> }>).flatMap((e) => e.pendencias).some((p) => p.codigo === 'PERGUNTA_OBRIGATORIA')).toBe(false);
});

test('a API recusa mais opções que o máximo e opção fora da lista', async () => {
  const r = await api.post('/agents', { perfilId, nome: `E2E esteira api ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  const id = r.corpo.id as string;
  criados.push(id);
  let revisao = r.corpo.revisaoRascunho as number;
  const escolher = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.id': 'qualificar' }, revisaoBase: revisao });
  expect(escolher.status, JSON.stringify(escolher.corpo)).toBe(200);
  revisao = escolher.corpo.revisao ?? revisao + 1;
  const demais = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.respostas': { 'o-que-descobre': OPCOES.slice(0, 3) } }, revisaoBase: revisao });
  expect(demais.status, JSON.stringify(demais.corpo)).toBe(400);
  expect(JSON.stringify(demais.corpo)).toContain('Marque no máximo 2 opções.');
  const fora = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.respostas': { 'o-que-descobre': ['Outra coisa'] } }, revisaoBase: revisao });
  expect(fora.status, JSON.stringify(fora.corpo)).toBe(400);
  expect(JSON.stringify(fora.corpo)).toContain('Escolha uma das opções da lista.');
});
