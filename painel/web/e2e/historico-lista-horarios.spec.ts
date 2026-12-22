// Histórico com o que mudou, lista de agentes do cliente só com o que pede ação e horário da equipe mais fácil (E6.1, E7.1 e E4.6; João, 22/12).
// Sem IA paga e sem envio: a publicação é local e a leitura da Integração é simulada no navegador. O histórico da empresa está em dados-empresa.spec.ts.
import type { Page } from '@playwright/test';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';
import { comBancoLocal } from './preparar';
import { copiarFaixas } from '../src/app/(app)/agentes/[id]/_editor/horario-equipe';

const CELULAR = { width: 390, height: 844 };
const SUGESTAO = 'Nossa equipe está fora do horário agora e volta a atender no próximo expediente. Enquanto isso, sigo por aqui para ajudar no que der.';
let api: ClienteApi;
let id: string;
let nome: string;

const detalhe = async () => (await api.get(`/agents/${id}`)).corpo;
async function salvar(patch: Record<string, unknown>) {
  const r = await api.patch(`/agents/${id}/draft`, { patch, revisaoBase: (await detalhe()).revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}
async function publicar(nota: string) {
  const r = await api.post(`/agents/${id}/publish`, { nota, revisaoBase: (await detalhe()).revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}
/** Muda no rascunho um campo que o cliente não vê (só a Upp mexe nele). */
const mudarCampoOculto = () =>
  comBancoLocal(async (banco) => {
    await banco.query(`UPDATE agents SET rascunho = jsonb_set(rascunho, '{ia,instrucoes}', '{"ativas": true, "texto": "Texto interno da Upp"}') WHERE id = $1`, [id]);
  });
async function comoLeitor(page: Page) {
  // O seed não cria leitor: a sessão e o agente vêm da API, e só o papel e a permissão de editar são trocados.
  await page.route(`**/api/agents/${id}`, async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    await rota.fulfill({ response: resposta, json: { ...corpo, permissoes: { ...corpo.permissoes, editar: false } } });
  });
  await page.route(/\/api\/auth\/sessao$/, async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), papel: 'CLIENTE_LEITOR' } });
  });
}
async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}
async function abrirHistorico(page: Page) {
  await page.goto(`/agentes/${id}/versoes`);
  await aguardarCasca(page);
  await expect(page.locator('.u-versoes-lista')).toBeVisible();
}
const versao = (page: Page, n: number) => page.locator('li.u-versao').filter({ has: page.getByText(`Versão ${n}`, { exact: true }) });
const rascunho = (page: Page) => page.locator('li.u-versao').filter({ hasText: 'Não publicado' });

test.beforeEach(async ({ context, page }) => {
  api = await clienteApi('alfa');
  await garantirEmpresaPublicada(api);
  nome = `E2E histórico ${sufixo()}`;
  id = (await criarAgenteRascunho(api, nome)).id;
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
});
test.afterEach(async () => arquivarAgente(api, id));

test.describe('histórico do agente', () => {
  test('cada versão diz o que mudou e abre a comparação com a anterior, sem uma chamada por versão', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal', 'horarios.faixas': [{ dia: 6, inicio: '08:00', fim: '12:00' }] });
    await publicar('Segunda');
    await salvar({ 'regras.cliente': ['Pedir o nome'] });
    await publicar('Terceira');
    const comparacoes: string[] = [];
    page.on('request', (r) => { if (/\/(compare|versions\/\d+)/.test(r.url())) comparacoes.push(r.url()); });
    await abrirHistorico(page);
    await expect(versao(page, 3)).toContainText('Mudou: Regras');
    await expect(versao(page, 2)).toContainText('Mudou: Tom e identidade, Horário');
    await expect(versao(page, 1)).toContainText('Primeira publicação');
    await expect(versao(page, 1).getByRole('button', { name: /Ver o que mudou/ })).toHaveCount(0);
    expect(comparacoes).toEqual([]);
    // Rascunho igual ao publicado: nada no topo.
    await expect(rascunho(page)).toHaveCount(0);

    await versao(page, 2).getByRole('button', { name: 'Ver o que mudou na versão 2' }).click();
    const janela = page.getByRole('dialog', { name: 'Versão 1 comparada com a versão 2' });
    await expect(janela).toContainText('Formal e Objetivo');
    await expect(janela).toContainText('Sábado: 08:00 às 12:00');
    await expect(janela).not.toContainText('Pedir o nome');
  });

  test('rascunho com alterações no topo: selo, etapas e o editor a um clique; some depois de publicar', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal' });
    await abrirHistorico(page);
    await expect(page.locator('li.u-versao').first()).toContainText('Não publicado');
    await expect(rascunho(page)).toContainText('Mudou: Tom e identidade');
    await rascunho(page).getByRole('link', { name: 'Abrir o editor' }).click();
    await expect(page).toHaveURL(new RegExp(`/agentes/${id}$`));
    await publicar('Segunda');
    await abrirHistorico(page);
    await expect(versao(page, 2)).toContainText('Mudou: Tom e identidade');
    await expect(rascunho(page)).toHaveCount(0);
  });

  test('mudança em campo que o cliente não vê: a tela diz, sem citar o campo nem abrir uma comparação vazia', async ({ page }) => {
    const semMudanca = 'Nenhuma mudança nos campos que você pode ver.';
    await publicar('Primeira');
    await mudarCampoOculto();
    await publicar('Segunda');
    await abrirHistorico(page);
    await expect(versao(page, 2)).toContainText(semMudanca);
    await expect(page.getByRole('button', { name: /Ver o que mudou/ })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/Texto interno|Instruções adicionais/);
  });

  test('leitor, no celular: vê o que mudou e o rascunho, não restaura, e nada passa da largura', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal' });
    await publicar('Segunda');
    await salvar({ 'regras.cliente': ['Pedir o nome'] });
    await comoLeitor(page);
    await page.setViewportSize(CELULAR);
    await abrirHistorico(page);
    await expect(rascunho(page)).toContainText('Mudou: Regras');
    await expect(versao(page, 2)).toContainText('Mudou: Tom e identidade');
    await expect(page.getByRole('button', { name: 'Restaurar para o rascunho' })).toHaveCount(0);
    await semRolagemLateral(page);
    await versao(page, 2).getByRole('button', { name: 'Ver o que mudou na versão 2' }).click();
    await expect(page.getByRole('dialog', { name: 'Versão 1 comparada com a versão 2' })).toContainText('Formal e Objetivo');
    await semRolagemLateral(page);
  });

  test('a leitura do rascunho falhou: o rascunho continua no topo, com o editor', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal' });
    await page.route('**/review', (rota) => rota.fulfill({ status: 500, contentType: 'application/json', body: '{"codigo":"ERRO_INTERNO","mensagem":"Falha simulada"}' }));
    await abrirHistorico(page);
    await expect(rascunho(page)).toContainText('Não foi possível ver o que mudou no rascunho.');
    await expect(rascunho(page).getByRole('link', { name: 'Abrir o editor' })).toBeVisible();
  });
});

test.describe('lista de agentes do cliente', () => {
  const cartao = (page: Page) => page.locator('article.u-item-card').filter({ has: page.getByRole('heading', { name: nome }) });
  const chaveGuardada = (page: Page, configurada: boolean) =>
    page.route('**/api/tenant/integration', (rota) => (rota.request().method() === 'GET' ? rota.fulfill({ json: { uppchannel: { configurada, tokenFinal: configurada ? '1234' : null } } }) : rota.continue()));
  async function abrirLista(page: Page) {
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
    await expect(page.locator('article.u-item-card')).toHaveCount(1);
  }

  test('o cartão mostra nome, modelo, situação e só o que pede ação', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal' });
    await chaveGuardada(page, false);
    await abrirLista(page);
    await expect(page.getByText('Escolha, personalize e publique os agentes que atendem os clientes da sua empresa.')).toBeVisible();
    const modelo = (await detalhe()).perfil.nome as string;
    await expect(cartao(page).getByText(modelo, { exact: true })).toBeVisible();
    for (const aviso of ['Há alterações que ainda não foram publicadas.', 'Falta ligar ao Uppchannel', 'As respostas não chegam: falta a chave de acesso do Uppchannel.']) {
      await expect(cartao(page).getByText(aviso)).toBeVisible();
    }
    await expect(cartao(page)).not.toContainText(/Tom |Versão \d|publicada em|Atualizado em|Webhook|Sem descrição|token/i);
    await page.setViewportSize(CELULAR);
    await expect(cartao(page)).toBeVisible();
    await semRolagemLateral(page);
  });

  test('publicado, ligado e com a chave: nenhum aviso; o menu liga ao Uppchannel e continua completo', async ({ page }) => {
    await publicar('Primeira');
    await chaveGuardada(page, true);
    await abrirLista(page);
    await expect(cartao(page).locator('.u-agente-aviso-card')).toHaveText(['Falta ligar ao Uppchannel']);
    await page.getByRole('button', { name: `Ações do agente ${nome}` }).click();
    await expect(page.getByRole('menuitem')).toHaveText(['Abrir', 'Histórico de versões', 'Ligar ao Uppchannel', 'Duplicar', 'Arquivar']);
    await page.getByRole('menuitem', { name: 'Ligar ao Uppchannel' }).click();
    const modal = page.getByRole('dialog', { name: new RegExp(nome) });
    await modal.getByRole('button', { name: 'Gerar endereço de ligação' }).click();
    await expect(modal.getByText(/\/webhooks\//).first()).toBeVisible();
    await modal.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(cartao(page).locator('.u-agente-aviso-card')).toHaveCount(0);
  });

  test('agente arquivado não pede ação', async ({ page }) => {
    await arquivarAgente(api, id);
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
    await page.getByRole('button', { name: 'Arquivados', exact: true }).or(page.getByRole('tab', { name: 'Arquivados', exact: true })).click();
    await expect(cartao(page)).toBeVisible();
    await expect(cartao(page).locator('.u-agente-aviso-card')).toHaveCount(0);
  });
});

test('copiarFaixas: troca só os dias escolhidos e nunca o de origem', () => {
  const faixas = [{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 1, inicio: '13:00', fim: '18:00' }, { dia: 2, inicio: '10:00', fim: '11:00' }, { dia: 3, inicio: '09:00', fim: '10:00' }];
  expect(copiarFaixas(faixas, 1, [2, 0, 1])).toEqual([
    { dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 1, inicio: '13:00', fim: '18:00' }, { dia: 3, inicio: '09:00', fim: '10:00' },
    { dia: 2, inicio: '08:00', fim: '12:00' }, { dia: 2, inicio: '13:00', fim: '18:00' }, { dia: 0, inicio: '08:00', fim: '12:00' }, { dia: 0, inicio: '13:00', fim: '18:00' },
  ]);
  expect(faixas).toHaveLength(4);
});

test.describe('horário da equipe', () => {
  const doDia = async (dia: number) => ((await detalhe()).config.horarios.faixas as Array<{ dia: number; inicio: string; fim: string }>).filter((f) => f.dia === dia).map((f) => `${f.inicio}-${f.fim}`).sort();
  const mensagem = async () => (await detalhe()).config.horarios?.mensagemFora ?? '';
  async function abrirEtapa(page: Page) {
    await page.goto(`/agentes/${id}`);
    await aguardarCasca(page);
    await irParaEtapa(page, 'Horário da equipe');
  }

  test('copiar o horário de um dia para outros troca só os escolhidos; dia sem horário não tem o botão', async ({ page }) => {
    await salvar({ 'horarios.faixas': [{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 1, inicio: '13:00', fim: '18:00' }, { dia: 2, inicio: '10:00', fim: '11:00' }, { dia: 3, inicio: '09:00', fim: '10:00' }] });
    await abrirEtapa(page);
    await expect(page.getByRole('button', { name: 'Copiar para outros dias: Sábado' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Copiar para outros dias: Segunda-feira' }).click();
    const janela = page.getByRole('dialog', { name: 'Copiar o horário de Segunda-feira' });
    await expect(janela.getByRole('checkbox')).toHaveCount(6);
    await janela.getByRole('button', { name: 'Copiar', exact: true }).click();
    await expect(janela.getByText('Escolha ao menos um dia.')).toBeVisible();
    for (const dia of ['Terça-feira', 'Sábado']) await janela.getByRole('checkbox', { name: dia }).check({ force: true });
    await janela.getByRole('button', { name: 'Copiar', exact: true }).click();
    await expect(janela).toHaveCount(0);
    await expect.poll(() => doDia(6), { timeout: 15_000 }).toEqual(['08:00-12:00', '13:00-18:00']);
    expect(await doDia(2)).toEqual(['08:00-12:00', '13:00-18:00']);
    expect(await doDia(3)).toEqual(['09:00-10:00']);
    expect(await doDia(1)).toEqual(['08:00-12:00', '13:00-18:00']);
  });

  test('texto sugerido: preenche o campo vazio; com texto do cliente, só troca depois de confirmar', async ({ page }) => {
    await abrirEtapa(page);
    const campo = page.getByLabel('Orientação para fora do horário');
    const usar = page.getByRole('button', { name: 'Usar o texto sugerido' });
    await usar.click();
    await expect(campo).toHaveValue(SUGESTAO);
    await expect(usar).toHaveCount(0);
    await expect.poll(mensagem, { timeout: 15_000 }).toBe(SUGESTAO);

    await campo.fill('Voltamos amanhã às 8h.');
    await usar.click();
    const janela = page.getByRole('dialog', { name: 'Trocar o seu texto pelo sugerido?' });
    await expect(janela).toContainText(SUGESTAO);
    await janela.getByRole('button', { name: 'Cancelar' }).click();
    await expect(campo).toHaveValue('Voltamos amanhã às 8h.');
    await expect.poll(mensagem, { timeout: 15_000 }).toBe('Voltamos amanhã às 8h.');
    await usar.click();
    await janela.getByRole('button', { name: 'Trocar o texto' }).click();
    await expect(campo).toHaveValue(SUGESTAO);
    await expect.poll(mensagem, { timeout: 15_000 }).toBe(SUGESTAO);
  });

  test('leitor: sem copiar nem usar o texto sugerido; no celular, a janela de copiar cabe', async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await abrirEtapa(page);
    await page.getByRole('button', { name: 'Copiar para outros dias: Segunda-feira' }).click();
    await expect(page.getByRole('dialog', { name: 'Copiar o horário de Segunda-feira' })).toBeVisible();
    await semRolagemLateral(page);
    await comoLeitor(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrirEtapa(page);
    await expect(page.getByLabel('Orientação para fora do horário')).not.toBeEditable();
    await expect(page.getByRole('button', { name: /Copiar para outros dias|Usar o texto sugerido/ })).toHaveCount(0);
  });
});
