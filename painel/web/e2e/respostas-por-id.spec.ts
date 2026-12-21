// PR T1 (João, 21/12): respostas guardadas pelo id da opção, opção "Outro" nas perguntas de várias opções e pergunta do tipo link.
// O teste cria o próprio perfil de catálogo (como a Upp, pela API) para não depender do banco de desenvolvimento.
import type { Page } from '@playwright/test';
import { join } from 'node:path';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let upp: ClienteApi;
let definicao: Record<string, unknown>;
let perfilId = '';
const criados: string[] = [];

const LINK = 'Página de status dos serviços (link)';
const MULTIPLA = 'O que ele pergunta antes de orientar?';
const ESCOLHA = 'Como o cliente compra?';
const OPCOES_MULTIPLA = ['O que o cliente tentou fazer', 'O que apareceu na tela', 'Desde quando acontece'];
const OPCOES_ESCOLHA = [
  { id: 'op-1', texto: 'Pelo link de compra' },
  { id: 'op-2', texto: 'Com alguém da equipe' },
  { id: 'op-3', texto: 'Os dois, depende do produto' },
];
const ERRO_LINK = 'Informe um link completo, começando com http:// ou https://.';

function objetivos(opcoesEscolha = OPCOES_ESCOLHA) {
  return [
    {
      id: 'resolver',
      titulo: 'Orientar e encaminhar problemas',
      descricao: 'Resolve com a base o que for possível.',
      exemplos: [],
      perguntas: [
        { id: 'o-que-pergunta', texto: MULTIPLA, tipo: 'multipla', opcoes: OPCOES_MULTIPLA, maximo: 2, permiteOutro: true },
        { id: 'pagina-status', texto: LINK, tipo: 'link' },
        { id: 'como-compra', texto: ESCOLHA, tipo: 'escolha', opcoes: opcoesEscolha, obrigatoria: true },
      ],
    },
  ];
}

const etapaAtual = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' }).locator('[aria-current="step"] .u-editor__etapa-nome');
const foto = (page: Page, nome: string) => page.locator('section.u-editor__cartao').screenshot({ path: join(PASTA_EVIDENCIAS, 'respostas-por-id', `${nome}.png`) });
const salvou = (page: Page, id: string) => page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());
const respostasNaApi = async (id: string) => (await api.get(`/agents/${id}`)).corpo.config.objetivo.respostas as Record<string, unknown>;

/** Agente novo do perfil do teste, já com o objetivo escolhido, aberto na etapa do objetivo. */
async function abrirNoObjetivo(page: Page, respostas?: Record<string, unknown>): Promise<string> {
  const r = await api.post('/agents', { perfilId, nome: `E2E respostas ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  const id = r.corpo.id as string;
  criados.push(id);
  const escolher = await api.patch(`/agents/${id}/draft`, {
    patch: { 'objetivo.id': 'resolver', ...(respostas ? { 'objetivo.respostas': respostas } : {}) },
    revisaoBase: r.corpo.revisaoRascunho,
  });
  expect(escolher.status, JSON.stringify(escolher.corpo)).toBe(200);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await irAoObjetivo(page);
  return id;
}

/** Na criação o editor abre (e reabre, ao recarregar) no passo 1. */
async function irAoObjetivo(page: Page): Promise<void> {
  await aguardarCasca(page);
  await expect(etapaAtual(page)).toHaveText('Quem é');
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await expect(etapaAtual(page)).toHaveText('Objetivo');
}

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const { 'objetivo.descricao': _d, ...permissoes } = base.permissoes as Record<string, string>;
  definicao = {
    ...base,
    nome: `ZZ E2E respostas por id ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos: objetivos(),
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

test('link: o inválido mostra o erro no campo e não é salvo; o válido é salvo', async ({ page }) => {
  const id = await abrirNoObjetivo(page);
  const campo = page.getByRole('textbox', { name: LINK });
  await campo.fill('status da empresa');
  await expect(page.getByText(ERRO_LINK)).toBeVisible();
  await campo.fill('ftp://status.exemplo.com.br');
  await expect(page.getByText(ERRO_LINK)).toBeVisible();
  await foto(page, '1-link-invalido');
  // A API também recusa (400 no campo das respostas) e nada é gravado.
  const atual = (await api.get(`/agents/${id}`)).corpo;
  const recusado = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.respostas': { 'pagina-status': 'status da empresa' } }, revisaoBase: atual.revisaoRascunho });
  expect(recusado.status, JSON.stringify(recusado.corpo)).toBe(400);
  expect(JSON.stringify(recusado.corpo)).toContain(ERRO_LINK);
  expect((await respostasNaApi(id))['pagina-status']).toBeUndefined();

  await page.reload();
  await irAoObjetivo(page);
  const s = salvou(page, id);
  await page.getByRole('textbox', { name: LINK }).fill('https://status.exemplo.com.br');
  await page.getByRole('textbox', { name: LINK }).blur(); // o link grava ao sair do campo
  await s;
  await expect(page.getByText(ERRO_LINK)).toHaveCount(0);
  await expect.poll(async () => (await respostasNaApi(id))['pagina-status']).toBe('https://status.exemplo.com.br');
});

test('link: a resposta antiga que não é link aparece com o erro e não é apagada', async ({ page }) => {
  // Resposta gravada quando a pergunta ainda era de texto: a Upp troca o tipo depois.
  const comTexto = objetivos().map((o) => ({ ...o, perguntas: o.perguntas.map((p) => (p.id === 'pagina-status' ? { ...p, tipo: 'texto' } : p)) }));
  expect((await upp.put(`/profiles/${perfilId}`, { ...definicao, objetivos: comTexto })).status).toBe(200);
  const r = await api.post('/agents', { perfilId, nome: `E2E link antigo ${sufixo()}` });
  criados.push(r.corpo.id);
  const gravado = await api.patch(`/agents/${r.corpo.id}/draft`, {
    patch: { 'objetivo.id': 'resolver', 'objetivo.respostas': { 'pagina-status': 'olhar no site', 'como-compra': 'op-1' } },
    revisaoBase: r.corpo.revisaoRascunho,
  });
  expect(gravado.status, JSON.stringify(gravado.corpo)).toBe(200);
  expect((await upp.put(`/profiles/${perfilId}`, definicao)).status).toBe(200);

  await page.goto(`/agentes/${r.corpo.id}`);
  await aguardarCasca(page);
  await expect(etapaAtual(page)).toHaveText('Quem é');
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await expect(page.getByRole('textbox', { name: LINK })).toHaveValue('olhar no site');
  await expect(page.getByText(ERRO_LINK)).toBeVisible();
  // Mexer em outra pergunta não apaga a resposta antiga.
  const s = salvou(page, r.corpo.id);
  await page.getByRole('group', { name: ESCOLHA }).getByRole('radio', { name: 'Com alguém da equipe' }).check({ force: true });
  await s;
  expect(await respostasNaApi(r.corpo.id)).toEqual({ 'pagina-status': 'olhar no site', 'como-compra': 'op-2' });
});

test('"Outro": abre o campo, vazio mostra o erro, até 60 caracteres, conta para o máximo e desmarcar apaga o texto', async ({ page }) => {
  const id = await abrirNoObjetivo(page);
  const grupo = page.getByRole('group', { name: MULTIPLA });
  const outro = grupo.getByRole('checkbox', { name: 'Outro', exact: true });
  // "Outro" é a última opção.
  await expect(grupo.getByRole('checkbox').last()).toHaveAccessibleName('Outro');
  await outro.check({ force: true });
  const qual = grupo.getByRole('textbox', { name: 'Qual?' });
  await expect(qual).toBeVisible();
  await expect(grupo.getByText('Escreva o que ele também pergunta, ou desmarque "Outro".')).toBeVisible();
  await expect(grupo.getByText('Marque até 2 (1 de 2).')).toBeVisible();
  await qual.fill('x'.repeat(61));
  await expect(grupo.getByText('Use no máximo 60 caracteres.')).toBeVisible();
  await foto(page, '2-outro-longo');
  expect((await respostasNaApi(id))['o-que-pergunta']).toBeUndefined();

  const s = salvou(page, id);
  await qual.fill('Se já é cliente');
  await s;
  await expect.poll(async () => (await respostasNaApi(id))['o-que-pergunta']).toEqual(['outro:Se já é cliente']);

  // Conta para o máximo: com uma opção e o "Outro", as outras ficam desabilitadas.
  const s2 = salvou(page, id);
  await grupo.getByRole('checkbox', { name: OPCOES_MULTIPLA[0] }).check({ force: true });
  await s2;
  await expect(grupo.getByRole('checkbox', { name: OPCOES_MULTIPLA[1] })).toBeDisabled();
  await expect(grupo.getByText('Marque até 2 (2 de 2).')).toBeVisible();
  await expect.poll(async () => (await respostasNaApi(id))['o-que-pergunta']).toEqual(['op-1', 'outro:Se já é cliente']);
  await foto(page, '3-outro-no-maximo');

  // Desmarcar apaga o texto.
  const s3 = salvou(page, id);
  await outro.uncheck({ force: true });
  await s3;
  await expect(qual).toHaveCount(0);
  await expect.poll(async () => (await respostasNaApi(id))['o-que-pergunta']).toEqual(['op-1']);
  await outro.check({ force: true });
  await expect(grupo.getByRole('textbox', { name: 'Qual?' })).toHaveValue('');

  // A API recusa o "Outro" com 61 caracteres.
  const atual = (await api.get(`/agents/${id}`)).corpo;
  const longo = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.respostas': { 'o-que-pergunta': [`outro:${'x'.repeat(61)}`] } }, revisaoBase: atual.revisaoRascunho });
  expect(longo.status, JSON.stringify(longo.corpo)).toBe(400);
});

test('a Upp troca o texto de uma opção e o agente continua com a resposta marcada; opção removida volta a pendência', async ({ page }) => {
  const id = await abrirNoObjetivo(page, { 'como-compra': 'op-2' });
  await expect(page.getByRole('group', { name: ESCOLHA }).getByRole('radio', { name: 'Com alguém da equipe' })).toBeChecked();

  const renomeadas = OPCOES_ESCOLHA.map((o) => (o.id === 'op-2' ? { ...o, texto: 'Com um vendedor' } : o));
  expect((await upp.put(`/profiles/${perfilId}`, { ...definicao, objetivos: objetivos(renomeadas) })).status).toBe(200);
  await page.reload();
  await irAoObjetivo(page);
  await expect(page.getByRole('group', { name: ESCOLHA }).getByRole('radio', { name: 'Com um vendedor' })).toBeChecked();
  const pendenciasDaPergunta = async () =>
    ((await api.get(`/agents/${id}/validation`)).corpo.etapas as Array<{ pendencias: Array<{ codigo: string; referencia?: string }> }>)
      .flatMap((e) => e.pendencias)
      .filter((p) => p.referencia === 'como-compra');
  expect(await pendenciasDaPergunta()).toEqual([]);
  await foto(page, '4-opcao-renomeada');

  // Removida do catálogo: a resposta deixa de contar e a obrigatória volta a ter pendência.
  expect((await upp.put(`/profiles/${perfilId}`, { ...definicao, objetivos: objetivos(renomeadas.filter((o) => o.id !== 'op-2')) })).status).toBe(200);
  expect((await pendenciasDaPergunta()).map((p) => p.codigo)).toEqual(['PERGUNTA_OBRIGATORIA']);
  expect((await upp.put(`/profiles/${perfilId}`, definicao)).status).toBe(200);
});
