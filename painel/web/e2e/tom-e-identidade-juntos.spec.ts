// E4.2 (DEV-364; João, 22/12): tom, saudação, encerramento e assinar numa etapa só, com os botões dos marcadores e a prévia com os nomes reais.
// Os dois Gestores têm sugestão própria e não oferecem "Assinar". Sem IA: a prévia é montada na tela.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, entrarComo, garantirEmpresaPublicada, HORARIO_EQUIPE_E2E, irParaEtapa, limparSobrasE2E, sufixo, type ClienteApi } from './ajudantes';

const TITULO = 'Como o seu agente se apresenta';
const CURTO = 'Tom e identidade';
const SAUDACAO_DO_GESTOR = 'Olá! Eu sou {{nome}}. O que você quer ver sobre o atendimento?';
const NOTA_PREVIA = 'O agente usa estes textos como base e pode variar as palavras em cada conversa.';

let api: ClienteApi;
let upp: ClienteApi;
let nomeEmpresa: string;
const criados: string[] = [];
const modelos: Array<{ id: string; definicao: Record<string, unknown> }> = [];

const menu = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' });
const etapaAtual = (page: Page) => menu(page).locator('[aria-current="step"] .u-editor__etapa-nome');
const saudacao = (page: Page) => page.getByRole('textbox', { name: 'Saudação' });
const encerramento = (page: Page) => page.getByRole('textbox', { name: 'Encerramento' });
const previa = (page: Page) => page.getByRole('region', { name: 'Prévia das mensagens' });
const baloes = (page: Page) => previa(page).locator('.u-agente-previa__balao');
const assinar = (page: Page) => page.getByRole('group', { name: 'Assinar a conversa' });
const mais = (page: Page, o: 'agente' | 'empresa', campo: 'saudação' | 'encerramento') => page.getByRole('button', { name: `+ nome ${o === 'agente' ? 'do agente' : 'da empresa'} (${campo})` });
const cursor = (campo: Locator) => campo.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd, document.activeElement === el]);
/** Leva o cursor pelo teclado; com `ate`, seleciona até lá. */
async function porCursor(campo: Locator, de: number, ate = de) {
  await campo.press('Control+Home');
  for (let i = 0; i < de; i++) await campo.press('ArrowRight');
  for (let i = de; i < ate; i++) await campo.press('Shift+ArrowRight');
}

async function criar(nomePerfil: string | { id: string }, patch: Record<string, unknown> = {}) {
  const perfilId = typeof nomePerfil === 'string' ? (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === nomePerfil)?.id : nomePerfil.id;
  expect(perfilId, `modelo ${JSON.stringify(nomePerfil)} no catálogo da Demo Alfa`).toBeTruthy();
  const r = await api.post('/agents', { perfilId, nome: `E2E junto ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  if (Object.keys(patch).length) await gravar(r.corpo.id, patch);
  return { id: r.corpo.id as string, nome: r.corpo.nome as string };
}
async function gravar(id: string, patch: Record<string, unknown>) {
  const r = await api.patch(`/agents/${id}/draft`, { patch, revisaoBase: (await api.get(`/agents/${id}`)).corpo.revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}
const identidade = async (id: string) => (await api.get(`/agents/${id}`)).corpo.config.identidade as { nome: string; assinar: boolean; saudacao: string; encerramento: string };

async function abrir(page: Page, id: string, rota = '/agentes') {
  await page.goto(`${rota}/${id}`);
  await aguardarCasca(page);
}
async function abrirEtapa(page: Page, id: string, rota?: string) {
  await abrir(page, id, rota);
  await menu(page).getByRole('button', { name: new RegExp(CURTO) }).click();
  await expect(page.locator('#titulo-etapa')).toHaveText(TITULO);
}

/** Modelo próprio, para mudar as permissões dos textos sem tocar no catálogo. */
async function criarModelo(permissoes: Record<string, string>, ocultos: string[]) {
  const base = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Atendimento geral');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...resto } = base;
  const { 'objetivo.descricao': _d, ...atuais } = resto.permissoes as Record<string, string>;
  const novas: Record<string, string> = { ...atuais, ...permissoes };
  for (const o of ocultos) novas[o] = 'oculto';
  const definicao = { ...resto, nome: `ZZ E2E junto ${sufixo()}`, ativo: true, situacaoCatalogo: 'PUBLICADO', permissoes: novas, padroes: { ...resto.padroes, identidade: { ...resto.padroes.identidade, assinar: true } } };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  expect((await upp.put(`/profiles/${criado.corpo.id}/tenants`, { todasEmpresas: true, tenantIds: [] })).status).toBe(200);
  modelos.push({ id: criado.corpo.id, definicao });
  return { id: criado.corpo.id as string };
}

/** Faz a API responder como antes da junção: uma pendência na etapa antiga "tom". */
async function pendenciaNaEtapaTom(page: Page) {
  await page.route('**/api/agents/*/validation', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    corpo.podeTestar = false;
    corpo.podePublicar = false;
    corpo.etapas.push({ id: 'tom', titulo: 'Tom', ok: false, pendencias: [{ etapa: 'tom', campo: null, codigo: 'E2E_TOM', mensagem: 'Pendência simulada na etapa antiga.', bloqueia: 'teste_e_publicacao' }] });
    await rota.fulfill({ response: resposta, json: corpo });
  });
}

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  await limparSobrasE2E(api);
  await garantirEmpresaPublicada(api);
  nomeEmpresa = (await api.get('/tenants/atual/empresa')).corpo.publicada.dados.nomeFantasia;
  expect(nomeEmpresa).toBeTruthy();
});
test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  for (const m of modelos) await upp.put(`/profiles/${m.id}`, { ...m.definicao, ativo: false });
});
test.beforeEach(async ({ context, page }) => {
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 1000 });
});

test('uma etapa só, na ordem tom, saudação, encerramento e assinar, também pelo teclado', async ({ page }) => {
  const { id } = await criar('Atendimento geral');
  await abrirEtapa(page, id);
  const nomes = await menu(page).locator('.u-editor__etapa-nome').allTextContents();
  expect(nomes.filter((n) => /tom|identidade/i.test(n))).toEqual([CURTO]);
  const partes = [page.getByRole('group', { name: 'Estilo de tom' }), saudacao(page), encerramento(page), assinar(page), previa(page)];
  const topos: number[] = [];
  for (const p of partes) {
    await expect(p).toBeVisible();
    topos.push((await p.boundingBox())!.y);
  }
  expect(topos).toEqual([...topos].sort((a, b) => a - b));

  // Tab: do texto aos botões dele, e deles ao texto seguinte.
  await saudacao(page).focus();
  for (const alvo of [mais(page, 'agente', 'saudação'), mais(page, 'empresa', 'saudação'), encerramento(page), mais(page, 'agente', 'encerramento'), mais(page, 'empresa', 'encerramento')]) {
    await page.keyboard.press('Tab');
    await expect(alvo).toBeFocused();
  }
});

test('id antigo "tom" leva à etapa única: contagem do menu, "Ir para a etapa" e "Editar" da revisão final', async ({ page }) => {
  const { id } = await criar('Atendimento geral', { 'horarios.faixas': HORARIO_EQUIPE_E2E });
  await pendenciaNaEtapaTom(page);
  await abrir(page, id);
  await expect(menu(page).getByRole('button', { name: new RegExp(`${CURTO}.*1 pendência`) })).toBeVisible();
  await page.getByRole('complementary', { name: 'Teste do agente' }).getByRole('button', { name: `Ir para a etapa ${CURTO}` }).click();
  await expect(page.locator('#titulo-etapa')).toHaveText(TITULO);
  await expect(page.getByRole('group', { name: 'Estilo de tom' })).toBeVisible();

  // Revisão final de uma API antiga: a etapa ainda vem como "tom".
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.route('**/api/agents/*/review*', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    corpo.etapas = corpo.etapas.map((e: { etapa: string }) => (e.etapa === 'identidade' ? { ...e, etapa: 'tom', titulo: 'Tom de voz' } : e));
    await rota.fulfill({ response: resposta, json: corpo });
  });
  await page.reload();
  await aguardarCasca(page);
  await menu(page).getByRole('button', { name: /Modelo de IA/ }).click(); // preenche o modelo recomendado e libera "Publicar"
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Editar: Tom de voz' }).click();
  await expect(page.locator('#titulo-etapa')).toHaveText(TITULO);
});

test('trava da criação: com pendência nesta etapa, as seguintes não abrem; resolvida, abrem', async ({ page }) => {
  const { id } = await criar('Atendimento geral', { 'identidade.saudacao': '' });
  await abrirEtapa(page, id);
  const seguinte = menu(page).getByRole('button', { name: /Produtos|Regras/ }).first();
  await expect(seguinte).toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Para continuar' })).toBeVisible();
  await expect(etapaAtual(page)).toHaveText(CURTO);
  // Vazia, a saudação não vira balão.
  await expect(baloes(page)).toHaveCount(1);
  await mais(page, 'agente', 'saudação').click();
  await expect(saudacao(page)).toHaveValue('{{nome}}');
  await expect(seguinte).not.toHaveAttribute('aria-disabled', 'true');
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await expect(etapaAtual(page)).not.toHaveText(CURTO);
});

test('os botões inserem o marcador no cursor, trocam a seleção e devolvem o cursor; em 150 caracteres não inserem e avisam', async ({ page }) => {
  const { id } = await criar('Atendimento geral', { 'identidade.saudacao': 'Oi, aqui!', 'identidade.encerramento': 'Até logo' });
  await abrirEtapa(page, id);
  // Campo que nunca recebeu o cursor: entra no fim.
  await mais(page, 'empresa', 'encerramento').click();
  await expect(encerramento(page)).toHaveValue('Até logo{{empresa}}');
  await expect(saudacao(page)).toHaveValue('Oi, aqui!');
  // Quem só passa pelo campo com Tab não escolheu lugar: também entra no fim.
  await page.getByRole('button', { name: 'Voltar à sugestão (saudação)' }).focus();
  await page.keyboard.press('Tab');
  await expect(encerramento(page)).toBeFocused();
  await encerramento(page).fill('Tchau');
  await saudacao(page).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(saudacao(page)).toHaveValue('Oi, aqui!{{nome}}');
  await saudacao(page).fill('Oi, aqui!');

  await porCursor(saudacao(page), 4);
  await mais(page, 'agente', 'saudação').click();
  await expect(saudacao(page)).toHaveValue('Oi, {{nome}}aqui!');
  expect(await cursor(saudacao(page))).toEqual([12, 12, true]);
  // O segundo entra logo depois do primeiro.
  await mais(page, 'empresa', 'saudação').click();
  await expect(saudacao(page)).toHaveValue('Oi, {{nome}}{{empresa}}aqui!');
  // Texto selecionado é trocado; pelo teclado.
  await saudacao(page).fill('Oi, FULANO!');
  await porCursor(saudacao(page), 4, 10);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(saudacao(page)).toHaveValue('Oi, {{nome}}!');
  await expect.poll(async () => (await identidade(id)).saudacao).toBe('Oi, {{nome}}!');

  // Limite: 142 + 8 = 150 cabe; com 143, não.
  await saudacao(page).fill('a'.repeat(142));
  await mais(page, 'agente', 'saudação').click();
  await expect(saudacao(page)).toHaveValue(`${'a'.repeat(142)}{{nome}}`);
  await saudacao(page).fill('b'.repeat(143));
  await porCursor(saudacao(page), 0);
  await mais(page, 'agente', 'saudação').click();
  await expect(saudacao(page)).toHaveValue('b'.repeat(143));
  await expect(page.getByRole('status').filter({ hasText: 'Não cabe: o texto passaria de 150 caracteres.' })).toBeVisible();
  // Trocar uma seleção que abre espaço cabe, e o aviso sai.
  await porCursor(saudacao(page), 0, 8);
  await mais(page, 'agente', 'saudação').click();
  await expect(saudacao(page)).toHaveValue(`{{nome}}${'b'.repeat(135)}`);
  await expect(page.getByText('Não cabe: o texto passaria de 150 caracteres.')).toHaveCount(0);
});

test('prévia: nomes reais, muda enquanto digita, assina quando ligado e não mostra o encerramento vazio', async ({ page }) => {
  const { id, nome } = await criar('Atendimento geral', { 'identidade.saudacao': 'Oi! Sou {{nome}}, da {{empresa}}.', 'identidade.encerramento': 'Tchau da {{empresa}}.', 'identidade.assinar': false });
  await abrirEtapa(page, id);
  await expect(baloes(page)).toHaveText([`Oi! Sou ${nome}, da ${nomeEmpresa}.`, `Tchau da ${nomeEmpresa}.`]);
  await expect(previa(page)).toContainText(NOTA_PREVIA);
  // Nada chama a IA: digitar só salva o rascunho.
  const pedidos: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET') pedidos.push(new URL(r.url()).pathname); });
  await saudacao(page).press('Control+End');
  await saudacao(page).pressSequentially(' {{nome}} de novo');
  await expect(baloes(page).first()).toHaveText(`Oi! Sou ${nome}, da ${nomeEmpresa}. ${nome} de novo`);
  await expect.poll(async () => (await identidade(id)).saudacao).toContain('de novo');
  expect(pedidos.filter((p) => !p.endsWith(`/agents/${id}/draft`))).toEqual([]);

  await assinar(page).getByRole('button', { name: 'Sim' }).or(assinar(page).getByRole('radio', { name: 'Sim' })).first().click({ force: true });
  await expect(baloes(page).first()).toHaveText(new RegExp(`^\\*${nome}:\\*\\s*Oi! Sou ${nome}`));
  await expect(baloes(page).nth(1)).toHaveText(new RegExp(`^\\*${nome}:\\*\\s*Tchau`));
  await encerramento(page).fill('');
  await expect(baloes(page)).toHaveCount(1);
  // O que a pessoa escreve é texto, nunca código da página, e `$&` não vira outra coisa.
  await saudacao(page).fill('<b>$& {{outro}}</b> {{nome}}');
  await expect(baloes(page).first()).toContainText(`<b>$& {{outro}}</b> ${nome}`);
});

test('prévia com o nome do agente vazio e com a empresa sem nome fantasia', async ({ page }) => {
  const { id } = await criar('Atendimento geral', { 'identidade.saudacao': 'Sou {{nome}}, da {{empresa}}.', 'identidade.encerramento': '' });
  const conta = (await api.get('/auth/sessao')).corpo.conta.nome as string;
  await page.route('**/api/tenants/atual/empresa', async (rota) => {
    if (rota.request().method() !== 'GET') return rota.fallback();
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    corpo.rascunho.dados.nomeFantasia = '';
    if (corpo.publicada) corpo.publicada.dados.nomeFantasia = '  ';
    await rota.fulfill({ response: resposta, json: corpo });
  });
  await abrir(page, id);
  await page.getByRole('textbox', { name: /Nome do agente/ }).fill('');
  await menu(page).getByRole('button', { name: new RegExp(CURTO) }).click();
  await expect(baloes(page)).toHaveText([`Sou Nome do agente, da ${conta}.`]);
});

test('Gestor novo: sugestão própria em todos os tons, sem "Assinar", e trocar o tom não pergunta', async ({ page }) => {
  for (const modelo of ['Gestor de Atendimento', 'Gestor de Relatórios']) {
    const { id, nome } = await criar(modelo);
    expect(await identidade(id)).toMatchObject({ saudacao: SAUDACAO_DO_GESTOR, encerramento: '', assinar: false });
    // Na criação, as perguntas do objetivo vêm antes: responde e segue pela esteira.
    await abrir(page, id);
    await irParaEtapa(page, TITULO);
    await expect(assinar(page)).toHaveCount(0);
    await expect(page.getByText('Assinar a conversa')).toHaveCount(0);
    await expect(baloes(page)).toHaveText([`Olá! Eu sou ${nome}. O que você quer ver sobre o atendimento?`]);
    await expect(page.getByRole('button', { name: /Voltar à sugestão/ })).toHaveCount(0);

    const tom = page.getByRole('group', { name: 'Estilo de tom' }).getByRole('radio', { name: /Natural e Próximo/ });
    await expect(async () => { await tom.check({ force: true, timeout: 2_000 }); }).toPass();
    await expect.poll(async () => (await api.get(`/agents/${id}`)).corpo.config.tom.preset).toBe('proximo');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(saudacao(page)).toHaveValue(SAUDACAO_DO_GESTOR);
    // Encerramento escrito pela pessoa: a sugestão é não ter encerramento, então não há sugestão a que voltar.
    await encerramento(page).fill('Até mais.');
    await expect(page.getByRole('button', { name: 'Voltar à sugestão (encerramento)' })).toHaveCount(0);
  }
});

test('Gestor que já existia: o texto antigo fica, "Assinar" ligado aparece para desligar e depois some', async ({ page }) => {
  const antiga = 'Olá. Sou {{nome}}, da {{empresa}}. Em que posso ajudar?';
  const { id } = await criar('Gestor de Atendimento', { 'identidade.assinar': true, 'identidade.saudacao': antiga });
  await abrir(page, id);
  await irParaEtapa(page, TITULO);
  await expect(saudacao(page)).toHaveValue(antiga);
  await expect(assinar(page)).toBeVisible();
  const tom = page.getByRole('group', { name: 'Estilo de tom' }).getByRole('radio', { name: /Natural e Próximo/ });
  await expect(async () => { await tom.check({ force: true, timeout: 2_000 }); }).toPass();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(saudacao(page)).toHaveValue(antiga);

  await assinar(page).getByRole('button', { name: 'Não' }).or(assinar(page).getByRole('radio', { name: 'Não' })).first().click({ force: true });
  await expect.poll(async () => (await identidade(id)).assinar).toBe(false);
  // Não some debaixo do dedo: dá para voltar atrás enquanto a pessoa está na etapa.
  await expect(assinar(page)).toBeVisible();
  await menu(page).getByRole('button', { name: /Quem é/ }).click();
  await menu(page).getByRole('button', { name: new RegExp(CURTO) }).click();
  await expect(saudacao(page)).toBeVisible();
  await expect(assinar(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Voltar à sugestão (saudação)' }).click();
  await expect(saudacao(page)).toHaveValue(SAUDACAO_DO_GESTOR);
});

test('bloqueado pela Upp, oculto e arquivado: só leitura, sem botões, com a prévia do que a pessoa pode ver', async ({ page }) => {
  const modelo = await criarModelo({ 'tom.preset': 'leitura', 'identidade.saudacao': 'leitura', 'identidade.assinar': 'leitura' }, ['identidade.encerramento']);
  const { id, nome } = await criar(modelo);
  await abrirEtapa(page, id);
  const cartao = page.locator('section.u-editor__cartao');
  await expect(cartao.getByRole('textbox')).toHaveCount(0);
  await expect(cartao.getByRole('radio')).toHaveCount(0);
  await expect(cartao.getByRole('button', { name: /^\+ nome/ })).toHaveCount(0);
  await expect(cartao.getByText('Encerramento')).toHaveCount(0);
  await expect(baloes(page)).toHaveCount(1);
  await expect(baloes(page).first()).toContainText(`*${nome}:*`);

  const outro = await criar('Atendimento geral');
  await arquivarAgente(api, outro.id);
  await abrirEtapa(page, outro.id);
  await expect(cartao.getByRole('textbox')).toHaveCount(0);
  await expect(cartao.getByRole('button', { name: /^\+ nome/ })).toHaveCount(0);
  await expect(baloes(page)).toHaveCount(2);
  await expect(baloes(page).first()).toContainText(outro.nome);
});

test('Upp em atendimento: a mesma etapa, com o nome da empresa do cliente na prévia', async ({ page, context }) => {
  const { id, nome } = await criar('Atendimento geral', { 'identidade.saudacao': 'Sou {{nome}}, da {{empresa}}.' });
  await entrarComo(context, 'upp');
  await abrirEtapa(page, id, `/upp/empresas/${COMPANY.alfa}/agentes`);
  await expect(baloes(page).first()).toHaveText(`Sou ${nome}, da ${nomeEmpresa}.`);
  await expect(page.getByRole('group', { name: 'Estilo de tom' })).toBeVisible();
  await expect(mais(page, 'empresa', 'saudação')).toBeEnabled();
  await expect(assinar(page)).toBeVisible();
});

test('celular: a etapa cabe na tela, os botões têm área de toque e o seletor mostra a etapa', async ({ page }) => {
  const { id } = await criar('Atendimento geral', { 'identidade.saudacao': 'a'.repeat(150) });
  await abrirEtapa(page, id);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('combobox', { name: /Etapa 2 de/ })).toContainText(`2. ${TITULO}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const cartao = (await page.locator('section.u-editor__cartao').boundingBox())!;
  for (const b of [mais(page, 'agente', 'saudação'), mais(page, 'empresa', 'saudação'), baloes(page).first()]) {
    const c = (await b.boundingBox())!;
    expect(c.x).toBeGreaterThanOrEqual(cartao.x);
    expect(c.x + c.width).toBeLessThanOrEqual(cartao.x + cartao.width);
    expect(c.height).toBeGreaterThanOrEqual(24);
  }
});
