// Resposta que não vale (link errado, "Outro" vazio ou longo) nas perguntas do objetivo (#54): fica na tela com o erro e nunca impede salvar
// as outras, nem ao trocar de objetivo (#52), nem depois de sair da etapa e voltar. Antes, a API recusava a gravação inteira (400) e o editor
// mostrava "Erro ao salvar". O valor antigo que o servidor já tem e que hoje não vale fica como está até a pessoa trocar.
import type { BrowserContext, Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, definirHorarioEquipe, entrarComo, sufixo, type ClienteApi } from './ajudantes';

const MULTIPLA = 'O que ele pergunta antes?';
const LINK = 'Página de status (link)';
const EXTRA = 'Só do Alfa?';
const ERRO_LINK = 'Informe um link completo, começando com http:// ou https://.';
const STATUS = 'https://status.exemplo.com.br';
const REPETIDAS = [
  { id: 'multi', texto: MULTIPLA, tipo: 'multipla', opcoes: ['Quando', 'Onde'], maximo: 2, permiteOutro: true },
  { id: 'status', texto: LINK, tipo: 'link' },
];

let api: ClienteApi;
let upp: ClienteApi;
let definicao: Record<string, unknown>;
let perfilId = '';
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const { 'objetivo.descricao': _d, ...permissoes } = base.permissoes as Record<string, string>;
  definicao = {
    ...base,
    nome: `ZZ E2E troca com resposta inválida ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos: [
      { id: 'a', titulo: 'Objetivo Alfa', descricao: 'x', exemplos: [], perguntas: [...REPETIDAS, { id: 'extra', texto: EXTRA, tipo: 'sim_nao' }] },
      { id: 'b', titulo: 'Objetivo Bravo', descricao: 'x', exemplos: [], perguntas: REPETIDAS },
    ],
    permissoes: { ...permissoes, 'objetivo.id': 'edicao', 'objetivo.respostas': 'edicao' },
    padroes: { ...base.padroes, objetivo: { id: null, respostas: {} } },
  };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  perfilId = criado.corpo.id;
  expect((await upp.put(`/profiles/${perfilId}/tenants`, { todasEmpresas: true, tenantIds: [] })).status).toBe(200);
});

test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  if (perfilId) await upp.put(`/profiles/${perfilId}`, { ...definicao, ativo: false });
});

for (const caso of ['"Outro" vazio', 'link inválido'] as const) {
  test(`trocar de objetivo com ${caso}: grava o objetivo novo e só as respostas válidas, sem erro ao salvar`, async ({ context, page }) => {
    await entrarComo(context, 'alfa');
    const r = await api.post('/agents', { perfilId, nome: `E2E troca inválida ${sufixo()}` });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    const id = r.corpo.id as string;
    criados.push(id);
    const inicio = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.id': 'a', 'objetivo.respostas': { extra: true, multi: ['op-1'] } }, revisaoBase: r.corpo.revisaoRascunho });
    expect(inicio.status, JSON.stringify(inicio.corpo)).toBe(200);
    await page.goto(`/agentes/${id}`);
    await aguardarCasca(page);
    await page.getByRole('button', { name: 'Próxima etapa' }).click();
    if (caso === 'link inválido') await page.getByRole('textbox', { name: LINK }).fill('status da empresa');
    else await page.getByRole('group', { name: MULTIPLA }).getByRole('checkbox', { name: 'Outro', exact: true }).check({ force: true });

    const troca = page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && (x.request().postData() ?? '').includes('"objetivo.id"'));
    await page.getByRole('radio', { name: /Objetivo Bravo/ }).check({ force: true });
    expect((await troca).status()).toBe(200);
    await expect(page.getByText('Erro ao salvar')).toHaveCount(0);
    expect((await api.get(`/agents/${id}`)).corpo.config.objetivo).toEqual({ id: 'b', respostas: { multi: ['op-1'] } });
  });
}

const objetivoNaApi = async (id: string) => (await api.get(`/agents/${id}`)).corpo.config.objetivo as { id: string; respostas: Record<string, unknown> };

/** Agente novo com o objetivo Alfa e estas respostas. */
async function criarComRespostas(respostas: Record<string, unknown>): Promise<string> {
  const r = await api.post('/agents', { perfilId, nome: `E2E resposta inválida ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  const gravado = await api.patch(`/agents/${r.corpo.id}/draft`, { patch: { 'objetivo.id': 'a', 'objetivo.respostas': respostas }, revisaoBase: r.corpo.revisaoRascunho });
  expect(gravado.status, JSON.stringify(gravado.corpo)).toBe(200);
  return r.corpo.id;
}

async function abrirNoObjetivo(context: BrowserContext, page: Page, id: string): Promise<void> {
  await entrarComo(context, 'alfa');
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
}

/** Sai para o passo 1 pelo menu de etapas e volta: as perguntas são montadas de novo. */
async function sairDaEtapaEVoltar(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button').first().click();
  await expect(page.getByRole('group', { name: MULTIPLA })).toHaveCount(0);
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await expect(page.getByRole('group', { name: MULTIPLA })).toBeVisible();
}

/** Marca algo na tela e devolve a situação da gravação que saiu disso. */
async function gravar(page: Page, id: string, agir: () => Promise<void>): Promise<number> {
  const gravacao = page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH');
  await agir();
  return (await gravacao).status();
}

/** A pergunta do tipo link grava quando a pessoa sai do campo. */
async function preencherESair(campo: Locator, valor: string): Promise<void> {
  await campo.fill(valor);
  await campo.blur();
}

const marcarExtra = (page: Page) => page.getByRole('group', { name: EXTRA }).getByRole('radio', { name: 'Sim' }).check({ force: true });

for (const caso of ['link inválido', '"Outro" longo demais'] as const) {
  test(`${caso}: depois de sair da etapa e voltar, as outras respostas continuam sendo salvas`, async ({ context, page }) => {
    const id = await criarComRespostas({ status: STATUS, multi: ['op-1'] });
    await abrirNoObjetivo(context, page, id);
    const grupo = page.getByRole('group', { name: MULTIPLA });
    const errada = caso === 'link inválido' ? page.getByRole('textbox', { name: LINK }) : grupo.getByRole('textbox', { name: 'Qual?' });
    if (caso !== 'link inválido') await grupo.getByRole('checkbox', { name: 'Outro', exact: true }).check({ force: true });
    await errada.fill('x'.repeat(61));

    await sairDaEtapaEVoltar(page);
    await expect(errada).toHaveValue('x'.repeat(61));
    expect(await gravar(page, id, () => marcarExtra(page))).toBe(200);
    await expect(page.getByText('Erro ao salvar')).toHaveCount(0);
    expect(await objetivoNaApi(id)).toEqual({ id: 'a', respostas: { status: STATUS, multi: ['op-1'], extra: true } });
  });
}

test('resposta antiga que hoje não vale: nem voltar à etapa, nem trocar de objetivo mexem nela; só a pessoa troca', async ({ context, page }) => {
  // Gravada quando a pergunta ainda era de texto: a Upp troca o tipo depois.
  const objetivos = definicao.objetivos as Array<{ perguntas: Array<{ id: string }> }>;
  const comTexto = objetivos.map((o) => ({ ...o, perguntas: o.perguntas.map((p) => (p.id === 'status' ? { ...p, tipo: 'texto' } : p)) }));
  expect((await upp.put(`/profiles/${perfilId}`, { ...definicao, objetivos: comTexto })).status).toBe(200);
  const id = await criarComRespostas({ status: 'olhar no site', multi: ['op-1'] });
  expect((await upp.put(`/profiles/${perfilId}`, definicao)).status).toBe(200);

  await abrirNoObjetivo(context, page, id);
  const link = page.getByRole('textbox', { name: LINK });
  await expect(link).toHaveValue('olhar no site');
  await expect(page.getByText(ERRO_LINK)).toBeVisible();

  // Troca por outra que também não vale, sai da etapa e volta: a antiga segue no servidor e as outras são salvas.
  await link.fill('olhar no blog');
  await sairDaEtapaEVoltar(page);
  expect(await gravar(page, id, () => marcarExtra(page))).toBe(200);
  expect(await objetivoNaApi(id)).toEqual({ id: 'a', respostas: { status: 'olhar no site', multi: ['op-1'], extra: true } });

  // Trocar de objetivo tira só o que não é do objetivo novo.
  expect(await gravar(page, id, () => page.getByRole('radio', { name: /Objetivo Bravo/ }).check({ force: true }))).toBe(200);
  expect(await objetivoNaApi(id)).toEqual({ id: 'b', respostas: { status: 'olhar no site', multi: ['op-1'] } });

  // Uma resposta que vale entra no lugar dela.
  expect(await gravar(page, id, () => preencherESair(link, STATUS))).toBe(200);
  expect(await objetivoNaApi(id)).toEqual({ id: 'b', respostas: { status: STATUS, multi: ['op-1'] } });
  await expect(page.getByText('Erro ao salvar')).toHaveCount(0);
});

test('a resposta que vale e ainda está sendo gravada não volta à anterior quando a seguinte não vale', async ({ context, page }) => {
  const id = await criarComRespostas({ status: 'https://antigo.exemplo.com.br' });
  await abrirNoObjetivo(context, page, id);
  let soltar = () => {};
  const presa = new Promise<void>((r) => { soltar = r; });
  await page.route(`**/agents/${id}/draft`, async (rota) => { await presa; await rota.continue(); }, { times: 1 });
  const link = page.getByRole('textbox', { name: LINK });
  const saiu = page.waitForRequest((x) => x.url().includes(`/agents/${id}/draft`) && x.method() === 'PATCH');
  await preencherESair(link, STATUS);
  await saiu;
  await link.fill(`${STATUS} ou no site`);
  await marcarExtra(page);
  soltar();
  await expect.poll(async () => (await objetivoNaApi(id)).respostas).toEqual({ status: STATUS, extra: true });
});

test('apagar o link aos poucos até sobrar "https://": o servidor fica com o link inteiro, não com um pedaço', async ({ context, page }) => {
  const id = await criarComRespostas({ status: STATUS });
  await abrirNoObjetivo(context, page, id);
  const link = page.getByRole('textbox', { name: LINK });
  await expect(link).toHaveValue(STATUS);
  await link.press('End');
  // Como quem segura a tecla: no caminho, "https://status.e" ainda vale como link.
  for (let i = STATUS.length; i > 'https://'.length; i--) await page.keyboard.press('Backspace');
  await expect(link).toHaveValue('https://');
  // Outra resposta vai para o servidor: o link que segue junto é o inteiro.
  expect(await gravar(page, id, () => marcarExtra(page))).toBe(200);
  await expect(page.getByText(ERRO_LINK)).toBeVisible();
  expect((await objetivoNaApi(id)).respostas).toEqual({ status: STATUS, extra: true });
});

test('link novo que não foi gravado por falta de rede não se perde quando o texto seguinte não vale', async ({ context, page }) => {
  const id = await criarComRespostas({ status: 'https://antigo.exemplo.com.br' });
  await abrirNoObjetivo(context, page, id);
  await page.route(`**/agents/${id}/draft`, (rota) => rota.abort('connectionfailed'), { times: 1 });
  const link = page.getByRole('textbox', { name: LINK });
  const caiu = page.waitForEvent('requestfailed', (x) => x.url().includes(`/agents/${id}/draft`));
  await preencherESair(link, STATUS);
  await caiu;
  await expect(page.getByText('Erro ao salvar')).toBeVisible();
  await link.fill(`${STATUS} ou no site`);
  expect(await gravar(page, id, () => marcarExtra(page))).toBe(200);
  expect((await objetivoNaApi(id)).respostas).toEqual({ status: STATUS, extra: true });
});

// O link só vai para o servidor quando a pessoa sai do campo ou cola o link inteiro: parar no meio não grava um pedaço dele.
test.describe('link: grava ao sair do campo', () => {
  const PEDACO = 'https://status.e';
  /** Mais que a espera da gravação automática (800 ms) somada à gravação. */
  const PAUSA = 2_000;
  const salvoAs = (page: Page) => page.getByText(/^Salvo às/);
  const naoSalvo = (page: Page) => page.getByText('Link ainda não salvo'); // texto aprovado pelo João em 21/12
  const statusNaApi = async (id: string) => (await objetivoNaApi(id)).respostas.status;

  async function abrir(context: BrowserContext, page: Page, respostas: Record<string, unknown> = {}) {
    const id = await criarComRespostas(respostas);
    await definirHorarioEquipe(api, id); // publicar exige o horário
    await abrirNoObjetivo(context, page, id);
    return { id, link: page.getByRole('textbox', { name: LINK }) };
  }

  test('apagar com pausa no meio: o servidor fica com o link inteiro, e a tela não diz "Salvo"', async ({ context, page }) => {
    const { id, link } = await abrir(context, page, { status: STATUS });
    expect(await gravar(page, id, () => marcarExtra(page))).toBe(200);
    await expect(salvoAs(page)).toBeVisible();
    await link.press('End');
    for (let i = STATUS.length; i > PEDACO.length; i--) await page.keyboard.press('Backspace');
    await expect(link).toHaveValue(PEDACO);
    await page.waitForTimeout(PAUSA);
    expect(await statusNaApi(id)).toBe(STATUS);
    await expect(salvoAs(page)).toHaveCount(0);
    await expect(naoSalvo(page)).toBeVisible();

    for (let i = PEDACO.length; i > 'https://'.length; i--) await page.keyboard.press('Backspace');
    await link.blur();
    await page.waitForTimeout(PAUSA);
    expect(await statusNaApi(id)).toBe(STATUS);
    await expect(page.getByText(ERRO_LINK)).toBeVisible();
    await expect(salvoAs(page)).toHaveCount(0);
  });

  test('digitar com pausa no meio: nada vai antes da hora; ao sair do campo vai o link inteiro', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    await link.pressSequentially(PEDACO);
    await page.waitForTimeout(PAUSA);
    expect(await statusNaApi(id)).toBeUndefined();
    await expect(naoSalvo(page)).toBeVisible();
    await link.pressSequentially(STATUS.slice(PEDACO.length));
    expect(await gravar(page, id, () => link.blur())).toBe(200);
    expect(await statusNaApi(id)).toBe(STATUS);
    await expect(salvoAs(page)).toBeVisible();
    await expect(naoSalvo(page)).toHaveCount(0);
  });

  test('colar o link inteiro grava na hora, sem sair do campo', async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { id, link } = await abrir(context, page);
    await page.evaluate((v) => navigator.clipboard.writeText(v), STATUS);
    await link.focus();
    expect(await gravar(page, id, () => page.keyboard.press('Control+V'))).toBe(200);
    await expect(link).toBeFocused();
    expect(await statusNaApi(id)).toBe(STATUS);
    await expect(salvoAs(page)).toBeVisible();
  });

  test('direto do campo para outra etapa: o link é gravado', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    await link.pressSequentially(STATUS);
    await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button').first().click();
    await expect(link).toHaveCount(0);
    await expect.poll(() => statusNaApi(id)).toBe(STATUS);
    await expect(salvoAs(page)).toBeVisible();
  });

  test('direto do campo para "Testar": o link é gravado', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    await link.pressSequentially(STATUS);
    await page.getByRole('button', { name: /^(Testar|Ocultar teste)$/ }).click();
    await expect.poll(() => statusNaApi(id)).toBe(STATUS);
  });

  test('direto do campo para "Publicar": um clique só, e a versão publicada tem o link', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
    await expect(publicar).toBeEnabled();
    await link.pressSequentially(STATUS);
    await publicar.click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    const publicada = page.waitForResponse((x) => x.url().endsWith(`/agents/${id}/publish`));
    await modal.getByRole('button', { name: /^Publicar/ }).last().click();
    expect((await publicada).ok()).toBe(true);
    const detalhe = (await api.get(`/agents/${id}`)).corpo;
    expect(detalhe.config.objetivo.respostas.status).toBe(STATUS);
    expect(detalhe.alteracoesPendentes).toBe(false);
  });

  test('"Publicar" com o link que não conseguiu ser gravado não publica a versão sem ele', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    let publicou = false;
    await page.route(`**/agents/${id}/draft`, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ codigo: 'ERRO_INTERNO', mensagem: 'Falha simulada.' }) }));
    page.on('request', (r) => {
      if (r.url().endsWith(`/agents/${id}/publish`)) publicou = true;
    });
    await link.pressSequentially(STATUS);
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: /^Publicar/ }).last().click();
    await expect(modal.getByText(/As últimas alterações não foram salvas/)).toBeVisible(); // texto aprovado pelo João em 21/12
    expect(publicou).toBe(false);
    await expect(link).toHaveValue(STATUS);
  });

  test('trocar de janela no meio da digitação não conta como sair do campo', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    await link.pressSequentially(PEDACO);
    // O que o navegador faz ao perder a janela: avisa a saída, mas o campo continua sendo o ativo.
    await link.evaluate((el) => el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })));
    await page.waitForTimeout(PAUSA);
    expect(await statusNaApi(id)).toBeUndefined();
    expect(await gravar(page, id, () => link.blur())).toBe(200);
    expect(await statusNaApi(id)).toBe(PEDACO);
  });

  test('fechar a página direto do campo: o link é gravado; o inválido, não', async ({ context, page }) => {
    const { id, link } = await abrir(context, page);
    page.on('dialog', (d) => void d.accept());
    await link.pressSequentially(STATUS);
    await page.close({ runBeforeUnload: true });
    await expect.poll(() => statusNaApi(id)).toBe(STATUS);

    const outra = await context.newPage();
    outra.on('dialog', (d) => void d.accept());
    await abrirNoObjetivo(context, outra, id);
    await outra.getByRole('textbox', { name: LINK }).fill('https://');
    await outra.close({ runBeforeUnload: true });
    await new Promise((r) => setTimeout(r, PAUSA));
    expect(await statusNaApi(id)).toBe(STATUS);
  });
});
