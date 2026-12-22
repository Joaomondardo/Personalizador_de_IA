// DEV-361, entrega 10: a equipe Upp trabalha nos agentes de um cliente em /upp/empresas/:id/agentes. O caminho até publicar com MASTER e com UPP, a
// faixa, as confirmações com o nome do cliente, o registro com o nome da pessoa e o que o cliente lê ("Equipe Upp"). Sem IA de verdade.
// Os dois papéis são os de verdade (`entrarComoEquipe`); o que a API recusa à equipe está nos testes dela.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, criarAgenteRascunho, entrarComo, entrarComoEquipe, garantirEmpresaPublicada, HORARIO_EQUIPE_E2E, limparSobrasE2E, sufixo, type ClienteApi } from './ajudantes';

const EMPRESA = `/upp/empresas/${COMPANY.alfa}`;
const AGENTES = `${EMPRESA}/agentes`;
const ROTA = `/tenants/${COMPANY.alfa}/agents`;

let cliente: ClienteApi;
let upp: ClienteApi;
let nomeEmpresa: string;
let pessoa: string;
const criados: string[] = [];

test.beforeAll(async () => {
  cliente = await clienteApi('alfa');
  upp = await clienteApi('upp');
  await limparSobrasE2E(cliente);
  await garantirEmpresaPublicada(cliente);
  nomeEmpresa = (await upp.get(`/tenants/${COMPANY.alfa}`)).corpo.nome;
  const doLink = (await upp.get('/auth/sessao')).corpo.pessoa;
  pessoa = (await upp.get('/upp-admins')).corpo.itens.find((i: { pessoaId: string }) => i.pessoaId === doLink.id)?.pessoaRotulo;
  expect(nomeEmpresa && pessoa).toBeTruthy();
});
test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(cliente, id);
});
test.afterAll(async () => {
  await limparSobrasE2E(cliente);
  const bases = (await cliente.get('/knowledge-bases?busca=E2E%20Upp')).corpo as Array<{ id: string }>;
  for (const b of bases) await cliente.post(`/knowledge-bases/${b.id}/archive`);
});
test.beforeEach(async ({ context, page }) => {
  await entrarComo(context, 'upp');
  await page.setViewportSize({ width: 1440, height: 900 });
});

const faixa = (page: Page) => page.getByRole('alert').filter({ hasText: `Você está editando um agente do cliente ${nomeEmpresa}.` });
const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
const registro = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Registro', exact: true }) });

async function novoAgente(): Promise<{ id: string; nome: string }> {
  const a = await criarAgenteRascunho(cliente, `E2E agente ${sufixo()}`);
  criados.push(a.id);
  return { id: a.id, nome: a.nome };
}
async function publicar(id: string, nota = 'Publicado pelo teste'): Promise<void> {
  const revisaoBase = (await upp.get(`${ROTA}/${id}`)).corpo.revisaoRascunho;
  const r = await upp.post(`${ROTA}/${id}/publish`, { nota, revisaoBase });
  expect(r.status, JSON.stringify(r.corpo)).toBeLessThan(300);
}
async function abrirEditor(page: Page, id: string): Promise<void> {
  await page.goto(`${AGENTES}/${id}`);
  await aguardarCasca(page);
  await expect(faixa(page)).toBeVisible();
}
for (const papel of ['MASTER', 'UPP'] as const) {
  test(`${papel}: da aba "Agentes" até publicar e ver o histórico; nenhuma chamada sai para rota do cliente`, async ({ page, context }) => {
    test.setTimeout(60_000);
    if (papel === 'UPP') await entrarComoEquipe(context);
    const quem = papel === 'UPP' ? 'Pessoa da Equipe E2E' : pessoa;
    const chamadas: string[] = [];
    page.on('request', (r) => {
      const caminho = new URL(r.url()).pathname;
      if (caminho.startsWith('/api/')) chamadas.push(caminho.slice(4));
    });

    await page.goto(EMPRESA);
    await aguardarCasca(page);
    await expect(page.getByRole('tab', { name: 'Webhooks' })).toHaveCount(papel === 'MASTER' ? 1 : 0);
    await page.getByRole('tab', { name: 'Agentes', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${AGENTES}$`));
    await expect(page).toHaveTitle(`Agentes · ${nomeEmpresa} · Personalizador`);

    const nome = `E2E agente ${papel} ${sufixo()}`;
    await page.getByRole('button', { name: 'Novo agente' }).first().click();
    const criar = page.getByRole('dialog', { name: 'Escolher no catálogo' });
    await criar.getByRole('radio', { name: /Atendimento geral/ }).check({ force: true });
    await criar.getByRole('textbox', { name: /^Nome do agente/ }).fill(nome);
    await criar.getByRole('button', { name: 'Criar agente' }).click();
    await expect(page).toHaveURL(new RegExp(`${AGENTES}/[0-9a-f-]{36}$`));
    const id = page.url().split('/').pop()!;
    criados.push(id);
    await expect(faixa(page)).toContainText('O cliente vê suas alterações como "Equipe Upp".');
    await expect(page).toHaveTitle(`${nome} · ${nomeEmpresa} · Personalizador`);
    // Em tela larga, o chat de teste já abre ao lado do editor.
    await expect(page.getByRole('region', { name: 'Chat de teste' })).toBeVisible();

    // O horário da equipe é o que falta para publicar.
    const revisaoBase = (await upp.get(`${ROTA}/${id}`)).corpo.revisaoRascunho;
    expect((await upp.patch(`${ROTA}/${id}/draft`, { patch: { 'horarios.faixas': HORARIO_EQUIPE_E2E }, revisaoBase })).status).toBe(200);
    await page.reload();
    await page.getByRole('textbox', { name: /^Nome do agente/ }).fill(`${nome} v1`);
    await expect.poll(async () => (await cliente.get(`/agents/${id}`)).corpo.config.identidade.nome).toBe(`${nome} v1`);
    await expect(registro(page).getByRole('listitem').first()).toContainText(quem);
    await expect(registro(page)).toContainText('Campos: Nome do agente');

    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const modal = page.getByRole('dialog', { name: `Publicar no cliente ${nomeEmpresa}?` });
    await expect(modal.getByText('O cliente lê esta nota. Não escreva nomes da equipe.')).toBeVisible();
    await modal.getByRole('button', { name: /^Publicar/ }).click();
    await expect(modal).toBeHidden({ timeout: 30_000 });
    await expect(page.getByText('Publicado, mas ainda não recebe conversas')).toBeVisible();
    await expect(page.getByText(papel === 'MASTER' ? 'Gere o endereço na aba Webhooks desta empresa.' : 'Peça a um administrador da Upp para gerar o endereço na aba Webhooks.').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir Webhooks' })).toHaveCount(papel === 'MASTER' ? 1 : 0);
    await expect(registro(page).getByRole('listitem').first()).toContainText('Publicou a versão 1');

    await page.getByRole('button', { name: 'Mais ações', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Histórico de versões' }).click();
    await expect(page).toHaveURL(new RegExp(`${AGENTES}/${id}/versoes$`));
    await expect(faixa(page)).toBeVisible();
    await expect(page.getByText('Por Equipe Upp')).toBeVisible();

    expect(chamadas.some((c) => c.startsWith(ROTA))).toBe(true);
    expect(chamadas.filter((c) => /^\/(knowledge-bases|agents|tenant|profiles|providers|channel|channel-connections|tenants\/atual)(\/|$)/.test(c))).toEqual([]);
  });
}

test('o cliente lê "Equipe Upp" no histórico, sem o nome da pessoa, sem faixa e sem o quadro "Registro"', async ({ page, context }) => {
  const { id } = await novoAgente();
  await publicar(id);
  await context.clearCookies();
  await entrarComo(context, 'alfa');
  await page.goto(`/agentes/${id}/versoes`);
  await aguardarCasca(page);
  await expect(page.getByText('Por Equipe Upp')).toBeVisible();
  await expect(page.getByText(pessoa)).toHaveCount(0);
  await page.goto(`/agentes/${id}`);
  await expect(page.getByRole('navigation', { name: 'Etapas do agente' })).toBeVisible();
  await expect(page.getByText(/Você está editando um agente do cliente/)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Registro', exact: true })).toHaveCount(0);
  await expect(page.getByText(/O cliente não vê/)).toHaveCount(0);
});

for (const tela of [{ nome: 'computador', width: 1440, height: 700 }, { nome: 'celular', width: 375, height: 667 }]) {
  test(`${tela.nome}: a faixa com o nome do cliente continua visível ao rolar o editor`, async ({ page }) => {
    await page.setViewportSize({ width: tela.width, height: tela.height });
    const { id } = await novoAgente();
    await abrirEditor(page, id);
    // Rola de novo se a página ainda estava carregando: com pouco conteúdo o quadro já está à vista e nada rola.
    await expect(async () => {
      await registro(page).scrollIntoViewIfNeeded();
      expect(await page.locator('#conteudo').evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
    }).toPass({ timeout: 15_000 });
    await expect(faixa(page)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('computador: a conversa de teste que termina de carregar depois não devolve ao topo a página já rolada', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  const { id } = await novoAgente();
  let soltar = () => {};
  const solta = new Promise<void>((f) => { soltar = f; });
  await page.route(new RegExp(`/api${ROTA}/${id}/test$`), async (rota) => { await solta; await rota.fallback(); });
  await abrirEditor(page, id);
  await expect(page.getByRole('navigation', { name: 'Etapas do agente' })).toBeVisible();
  await registro(page).scrollIntoViewIfNeeded();
  const rolagem = () => page.locator('#conteudo').evaluate((el) => el.scrollTop);
  await expect.poll(rolagem).toBeGreaterThan(100);
  soltar();
  await expect(page.getByRole('log', { name: 'Conversa de teste' })).toContainText('Escreva abaixo para conversar');
  // Alguns pixels podem mudar com a altura do conteúdo; o topo, não.
  expect(await rolagem()).toBeGreaterThan(100);
});

test('a Upp conversa com o agente no chat de teste, vê os detalhes, e o cliente não vê a conversa dela', async ({ page }) => {
  const { id } = await novoAgente();
  await publicar(id);
  const chamadas: string[] = [];
  page.on('request', (r) => {
    const caminho = new URL(r.url()).pathname;
    if (caminho.startsWith('/api/')) chamadas.push(caminho.slice(4));
  });
  await abrirEditor(page, id);
  const chat = page.getByRole('region', { name: 'Chat de teste' });
  await chat.getByRole('textbox', { name: 'Mensagem para o agente' }).fill('Vocês abrem sábado?');
  await chat.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(chat.getByRole('log', { name: 'Conversa de teste' })).toContainText('Vocês abrem sábado?');
  await expect(chat.getByText('Ver detalhes').first()).toBeVisible({ timeout: 30_000 });
  expect(chamadas).toContain(`${ROTA}/${id}/test/messages`);
  expect(chamadas.filter((c) => c.startsWith('/agents'))).toEqual([]);
  expect((await cliente.get(`/agents/${id}/test`)).corpo).toMatchObject({ conversaId: null, mensagens: [] });
  await expect(registro(page)).toContainText('Iniciou uma conversa de teste');
});

test('cota da Upp esgotada: a tela mostra o texto da cota dela, não o da empresa', async ({ page }) => {
  const { id } = await novoAgente();
  const mensagem = 'A cota de 200 mensagens de teste da Upp nesta empresa acabou. Ela volta amanhã.';
  await page.route(new RegExp(`/api${ROTA}/${id}/test/messages$`), (rota) => rota.fulfill({ status: 429, json: { codigo: 'COTA_TESTE_ATINGIDA', mensagem, detalhes: { limiteDiario: 200 } } }));
  await abrirEditor(page, id);
  const chat = page.getByRole('region', { name: 'Chat de teste' });
  await chat.getByRole('textbox', { name: 'Mensagem para o agente' }).fill('Oi');
  await chat.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(chat.getByText(mensagem)).toBeVisible();
});

test('publicar pela Upp avisa quando o rascunho leva alteração do cliente; o cliente não vê o aviso', async ({ page, context }) => {
  const AVISO = 'Este rascunho tem alterações feitas pelo cliente que ainda não foram publicadas. Ao publicar, elas também vão ao ar.';
  const { id } = await novoAgente();
  await publicar(id);
  const revisaoBase = (await cliente.get(`/agents/${id}`)).corpo.revisaoRascunho;
  expect((await cliente.patch(`/agents/${id}/draft`, { patch: { 'regras.cliente': ['Não prometer prazo'] }, revisaoBase })).status).toBe(200);
  await abrirEditor(page, id);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: `Publicar no cliente ${nomeEmpresa}?` }).getByText(AVISO)).toBeVisible();
  await context.clearCookies();
  await entrarComo(context, 'alfa');
  await page.goto(`/agentes/${id}`);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Publicar o agente' })).toBeVisible();
  await expect(page.getByText(AVISO)).toHaveCount(0);
});

test('a etapa diz quais campos o cliente não vê', async ({ page }) => {
  const { id } = await novoAgente();
  const { ocultosAoCliente } = (await upp.get(`${ROTA}/${id}`)).corpo.perfil;
  expect(ocultosAoCliente).toContain('ia.temperatura');
  expect((await cliente.get(`/agents/${id}`)).corpo.perfil).not.toHaveProperty('ocultosAoCliente');
  await publicar(id); // publicado, as etapas abrem em qualquer ordem
  await abrirEditor(page, id);
  await etapa(page, /Modelo de IA/).click();
  const aviso = page.getByText(/^O cliente não vê estes campos:/);
  await expect(aviso).toContainText('Temperatura / nível de criatividade');
  await etapa(page, /Quem é/).click();
  await expect(aviso).toHaveCount(0);
});

test('arquivar e reativar dizem de qual cliente é o agente e se ele está no ar, na lista e no editor', async ({ page }) => {
  const rascunho = await novoAgente();
  const noAr = await novoAgente();
  await publicar(noAr.id);
  await page.goto(AGENTES);
  await aguardarCasca(page);
  const abrirMenu = async (nome: string, acao: string) => {
    await page.getByRole('button', { name: `Ações do agente ${nome}` }).click();
    await page.getByRole('menuitem', { name: acao }).click();
  };
  await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(rascunho.nome);
  await abrirMenu(rascunho.nome, 'Arquivar');
  await expect(page.getByRole('dialog', { name: `Arquivar o agente ${rascunho.nome} do cliente ${nomeEmpresa}?` })).toContainText('Este agente não está no ar: nenhuma conversa é afetada.');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(noAr.nome);
  await abrirMenu(noAr.nome, 'Arquivar');
  const arquivar = page.getByRole('dialog', { name: `Arquivar o agente ${noAr.nome} do cliente ${nomeEmpresa}?` });
  await expect(arquivar).toContainText('Este agente está no ar. Ele para de responder agora, inclusive nas conversas em andamento.');
  await arquivar.getByRole('button', { name: 'Arquivar agente' }).click();
  await expect(arquivar).toBeHidden();

  await abrirEditor(page, noAr.id);
  await page.getByRole('button', { name: 'Reativar agente' }).click();
  const reativar = page.getByRole('dialog', { name: `Reativar o agente ${noAr.nome} do cliente ${nomeEmpresa}?` });
  await expect(reativar).toContainText('Ele volta ao ar agora, com a versão 1.');
  await reativar.getByRole('button', { name: 'Reativar agente' }).click();
  await expect(page.getByText('Este agente está arquivado')).toHaveCount(0);
  expect((await cliente.get(`/agents/${noAr.id}`)).corpo.estado).toBe('PUBLICADO');
});

test('restaurar uma versão diz o cliente e que os campos que ele não vê também voltam', async ({ page }) => {
  const { id } = await novoAgente();
  await publicar(id);
  const revisaoBase = (await upp.get(`${ROTA}/${id}`)).corpo.revisaoRascunho;
  await upp.patch(`${ROTA}/${id}/draft`, { patch: { 'ia.temperatura': 0.3 }, revisaoBase });
  await publicar(id, 'Segunda');
  await page.goto(`${AGENTES}/${id}/versoes`);
  await aguardarCasca(page);
  await page.getByRole('listitem').filter({ hasText: 'Versão 1' }).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  const modal = page.getByRole('dialog', { name: `Restaurar a versão 1 no cliente ${nomeEmpresa}?` });
  await expect(modal).toContainText('inclusive os campos que o cliente não vê');
  await modal.getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  await expect(page).toHaveURL(new RegExp(`${AGENTES}/${id}$`));
  expect((await upp.get(`${ROTA}/${id}`)).corpo.config.ia.temperatura ?? null).toBeNull();
});

test('conflito com o cliente: o salvamento para, avisa, e o texto digitado continua na tela até recarregar', async ({ page }) => {
  const { id, nome } = await novoAgente();
  await abrirEditor(page, id);
  const revisaoBase = (await cliente.get(`/agents/${id}`)).corpo.revisaoRascunho;
  expect((await cliente.patch(`/agents/${id}/draft`, { patch: { 'identidade.nome': `${nome} cliente` }, revisaoBase })).status).toBe(200);
  const campo = page.getByRole('textbox', { name: /^Nome do agente/ });
  await campo.fill(`${nome} Upp`);
  await expect(page.getByText('Este agente foi alterado por outra pessoa').first()).toBeVisible();
  await expect(campo).toHaveValue(`${nome} Upp`);
  expect((await cliente.get(`/agents/${id}`)).corpo.config.identidade.nome).toBe(`${nome} cliente`);
  await page.getByRole('button', { name: 'Recarregar', exact: true }).click();
  await expect(campo).toHaveValue(`${nome} cliente`);
});

test('do agente para uma base vinculada, dentro da mesma empresa, com a faixa certa em cada tela', async ({ page }) => {
  const { id } = await novoAgente();
  const base = (await upp.post(`/tenants/${COMPANY.alfa}/knowledge-bases`, { nome: `E2E Upp ${sufixo()}`, tipo: 'FAQ' })).corpo;
  await upp.post(`/tenants/${COMPANY.alfa}/knowledge-bases/${base.id}/items/faq`, { pergunta: 'Entregam sábado?', resposta: 'Sim.' });
  await expect.poll(async () => (await upp.get(`/tenants/${COMPANY.alfa}/knowledge-bases/${base.id}`)).corpo.itens[0].status, { timeout: 30_000 }).toBe('PRONTO');
  await publicar(id);
  await abrirEditor(page, id);
  await etapa(page, /Conhecimento/).click();
  const linha = page.getByRole('listitem').filter({ hasText: base.nome });
  await linha.getByRole('button', { name: /^Adicionar/ }).click();
  await linha.getByRole('link', { name: base.nome }).click();
  await expect(page).toHaveURL(new RegExp(`${EMPRESA}/bases/${base.id}`));
  await expect(page.getByText(`Você está editando uma base do cliente ${nomeEmpresa}.`)).toBeVisible();
  // Aberta a partir de um card, a base sabe voltar para o agente certo.
  const card = (await upp.get(`${ROTA}/${id}`)).corpo.conhecimento.cards[0];
  if (card) {
    await page.goto(`${EMPRESA}/bases/${base.id}?agente=${id}&card=${card.id}`);
    await expect(page.getByRole('link', { name: 'Voltar para o agente' })).toHaveAttribute('href', `${AGENTES}/${id}`);
  }
});

test('olhar todas as etapas não altera o agente do cliente, e as etapas aparecem com o estilo do editor', async ({ page }) => {
  const { id } = await novoAgente();
  await publicar(id);
  const antes = (await upp.get(`${ROTA}/${id}`)).corpo;
  await abrirEditor(page, id);
  const etapas = page.getByRole('navigation', { name: 'Etapas do agente' });
  await expect(etapas.getByRole('list')).toHaveCSS('display', 'grid');
  const botoes = etapas.getByRole('button');
  for (let i = 0; i < (await botoes.count()); i++) {
    await botoes.nth(i).click();
    await page.waitForTimeout(500); // tempo para a tela gravar alguma coisa sozinha, se fosse gravar
  }
  await page.waitForTimeout(1500);
  expect((await upp.get(`${ROTA}/${id}`)).corpo).toMatchObject({ revisaoRascunho: antes.revisaoRascunho, estado: antes.estado });
});

test('o card da base muda sozinho quando a resposta fica pronta, sem recarregar a página', async ({ page }) => {
  test.setTimeout(60_000);
  const { id } = await novoAgente();
  const card = { id: 'c1', titulo: 'Prazos', obrigatorio: true, preenchido: false, preenchidoPelaEmpresa: false, paraQueServe: 'Teste.', exemplo: '', orientacoes: [] };
  let pronto = false;
  await page.route(new RegExp(`/api${ROTA}/${id}$`), async (rota) => {
    const r = await rota.fetch();
    const corpo = await r.json();
    corpo.conhecimento.vinculos = [{ baseId: id, revisaoId: id, situacao: 'OK', baseNome: 'Base de teste', numeroRevisao: 1, revisaoAtualId: id }];
    corpo.conhecimento.cards = [{ ...card, preenchido: pronto }];
    await rota.fulfill({ response: r, json: corpo });
  });
  await abrirEditor(page, id);
  await etapa(page, /Conhecimento/).click();
  await expect(page.getByText('Falta preencher').first()).toBeVisible();
  pronto = true;
  await expect(page.getByText('Falta preencher')).toHaveCount(0, { timeout: 15_000 });
});

test('"Produtos e serviços": o administrador edita; a equipe só lê e sabe por quê', async ({ page, context }) => {
  const { id } = await novoAgente();
  await publicar(id);
  const campo = page.getByRole('textbox', { name: /Produtos e serviços/ });
  await abrirEditor(page, id);
  await etapa(page, /Produtos/).click();
  await expect(campo).toBeEditable();
  const lerProdutos = async () => (await cliente.get('/tenants/atual/dados')).corpo.produtos as string | null;
  const original = await lerProdutos();
  const texto = `Produto de teste ${sufixo()}`;
  try {
    await campo.fill(texto);
    await campo.blur();
    await expect.poll(lerProdutos).toBe(texto);
  } finally {
    await cliente.patch('/tenants/atual/dados', { produtos: original });
  }
  await context.clearCookies();
  await entrarComoEquipe(context);
  await abrirEditor(page, id);
  await etapa(page, /Produtos/).click();
  await expect(page.getByText('Só o cliente ou um administrador da Upp altera os produtos e serviços.')).toBeVisible();
  await expect(campo).not.toBeEditable();
  await page.getByRole('link', { name: 'Abrir os dados da empresa' }).first().click();
  await expect(page.getByRole('tab', { name: 'Dados da empresa' })).toHaveAttribute('aria-selected', 'true');
});

test('empresa com o acesso desligado: a lista continua à vista; criar, duplicar e reativar ficam desabilitados, com o motivo; arquivar continua', async ({ page }) => {
  const { id, nome } = await novoAgente();
  await page.route(new RegExp(`/api/tenants/${COMPANY.alfa}$`), async (rota) => {
    const r = await rota.fetch();
    await rota.fulfill({ response: r, json: { ...(await r.json()), acessoHabilitado: false } });
  });
  await page.goto(AGENTES);
  await aguardarCasca(page);
  await expect(page.getByText(`O acesso do cliente ${nomeEmpresa} está desligado`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Novo agente' }).first()).toBeDisabled();
  await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
  await expect(page.getByRole('link', { name: nome })).toBeVisible();
  const menu = page.getByRole('button', { name: `Ações do agente ${nome}` });
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Duplicar' })).toBeDisabled();
  await expect(page.getByRole('menuitem', { name: 'Arquivar' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await arquivarAgente(cliente, id);
  await page.getByRole('tab', { name: 'Arquivados', exact: true }).click();
  await menu.click();
  await expect(page.getByRole('menuitem', { name: 'Reativar' })).toBeDisabled();
});

test('catálogo sem nenhum modelo liberado: o aviso diz o cliente e quem libera', async ({ page }) => {
  await page.route(new RegExp(`/api/tenants/${COMPANY.alfa}/profiles$`), (rota) => rota.fulfill({ json: { itens: [] } }));
  await page.goto(AGENTES);
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Novo agente' }).first().click();
  await expect(page.getByText(`Nenhum modelo está liberado para o cliente ${nomeEmpresa}. Um administrador da Upp pode liberar em Perfis.`)).toBeVisible();
});

test('a conta da Upp não tem a aba "Agentes"; agente ou empresa que não existe mostra o aviso certo, com volta', async ({ page }) => {
  const nada = '00000000-0000-4000-8000-000000000000';
  await page.goto(`/upp/empresas/${COMPANY.upp}/agentes`);
  await aguardarCasca(page);
  await expect(page.getByRole('tab', { name: 'Acesso' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Agentes', exact: true })).toHaveCount(0);
  await page.goto(`${AGENTES}/${nada}`);
  await expect(page.getByText('Agente não encontrado')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar para os agentes' })).toHaveAttribute('href', AGENTES);
  for (const empresa of [nada, COMPANY.upp]) {
    await page.goto(`/upp/empresas/${empresa}/agentes/${nada}`);
    await expect(page.getByText('Empresa não encontrada')).toBeVisible();
  }
});

test('produtos e serviços já na base: a etapa sai do editor e o card leva à base do cliente', async ({ page }) => {
  const { id } = await novoAgente();
  const card = { id: 'produtos-servicos', titulo: 'Produtos e serviços', paraQueServe: 'Teste.', exemplo: '', orientacoes: [], obrigatorio: true, preenchido: true };
  await page.route(new RegExp(`/api/tenants/${COMPANY.alfa}/produtos-na-base$`), (rota) =>
    rota.fulfill({ json: { estado: 'CORTADO', baseId: id, itemLogicoId: id, numeroRevisaoDaCopia: 1, copiadoEm: '2026-12-21T12:00:00.000Z', origemPreservada: true } }),
  );
  await page.route(new RegExp(`/api${ROTA}/${id}$`), async (rota) => {
    const r = await rota.fetch();
    const corpo = await r.json();
    corpo.conhecimento.cards = [card];
    await rota.fulfill({ response: r, json: corpo });
  });
  await abrirEditor(page, id);
  await expect(etapa(page, /Conhecimento/)).toBeVisible();
  await expect(etapa(page, /Produtos/)).toHaveCount(0);
  await etapa(page, /Conhecimento/).click();
  await expect(page.getByRole('link', { name: 'Abrir a base do card Produtos e serviços' })).toHaveAttribute('href', new RegExp(`^${EMPRESA}/bases/${id}\\?agente=${id}`));
});

test('regras em conflito: a Upp vê o aviso e "Publicar mesmo assim" publica o agente do cliente', async ({ page }) => {
  const { id } = await novoAgente();
  const { config, revisaoRascunho } = (await upp.get(`${ROTA}/${id}`)).corpo;
  const ativas = [...new Set([...(config.habilidades.ativas as string[]), 'transferir_para_equipe'])];
  const patch = { 'habilidades.ativas': ativas, 'regras.informacoesMencionar': ['Frete grátis'], 'regras.temasEvitar': ['frete gratis'], 'horarios.faixas': HORARIO_EQUIPE_E2E };
  expect((await upp.patch(`${ROTA}/${id}/draft`, { patch, revisaoBase: revisaoRascunho })).status).toBe(200);
  const publicacoes: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/publish')) publicacoes.push(new URL(r.url()).pathname);
  });
  await abrirEditor(page, id);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  const publicarNoCliente = page.getByRole('dialog', { name: `Publicar no cliente ${nomeEmpresa}?` });
  await publicarNoCliente.getByRole('textbox', { name: /Nota da publicação/ }).fill('Teste de conflito');
  await publicarNoCliente.getByRole('button', { name: /^Publicar/ }).click();
  await page.getByRole('dialog', { name: 'Revise estas regras antes de publicar' }).getByRole('button', { name: 'Publicar mesmo assim' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });
  expect(publicacoes).toEqual([`/api${ROTA}/${id}/publish`, `/api${ROTA}/${id}/publish`]);
  expect((await cliente.get(`/agents/${id}`)).corpo.estado).toBe('PUBLICADO');
});
