// DEV-366: o histórico e a revisão final mostram o mesmo resumo por etapa da API (docs/especificacoes/dev-366-comparador-por-etapa.md, seção 9).
// Textos de tela: PROPOSTA (aguardam aprovação da Upp). "Outra aba" é a API mexendo no rascunho depois que a tela abriu.
import type { Page } from '@playwright/test';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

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
async function vincular(baseId: string) {
  const r = await api.put(`/agents/${id}/knowledge`, { vinculos: [{ baseId }], revisaoBase: (await detalhe()).revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}
async function abrirEditor(page: Page) {
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toBeEnabled();
}
async function abrirRevisao(page: Page) {
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  const janela = page.getByRole('dialog', { name: 'Publicar o agente' });
  await expect(janela.getByRole('heading', { name: 'Revise antes de publicar' })).toBeVisible();
  return janela;
}
/** O cartão de uma etapa: o item da lista que tem o título dela. */
const cartao = (janela: ReturnType<Page['getByRole']>, titulo: string | RegExp) => janela.getByRole('listitem').filter({ has: janela.page().getByRole('heading', { name: titulo }) });

test.beforeEach(async ({ context }) => {
  api = await clienteApi('alfa');
  await garantirEmpresaPublicada(api);
  nome = `E2E comparador ${sufixo()}`;
  id = (await criarAgenteRascunho(api, nome)).id;
  await entrarComo(context, 'alfa');
});
test.afterEach(async () => arquivarAgente(api, id));

test.describe('histórico', () => {
  test('uma versão só: não há com o que comparar, e "Ver" mostra o resumo por etapa (caso 39)', async ({ page }) => {
    await publicar('Primeira');
    await page.goto(`/agentes/${id}/versoes`);
    await aguardarCasca(page);
    await expect(page.getByText('Esta é a primeira versão. Não há uma anterior para comparar.')).toBeVisible();
    const comparar = page.getByRole('button', { name: 'Comparar versões' });
    await expect(comparar).toBeDisabled();
    await expect(comparar).toHaveAccessibleDescription(/Publique uma segunda versão para comparar\./);
    await expect(page.getByRole('checkbox')).toHaveCount(0);

    await page.getByRole('button', { name: 'Ver', exact: true }).click();
    const gaveta = page.getByRole('dialog', { name: 'Versão 1' });
    await expect(gaveta.getByRole('heading', { name: 'Regras', exact: true })).toBeVisible();
    await expect(gaveta).toContainText(nome);
    await expect(gaveta).toContainText('Segunda: 08:00 às 18:00');
    await expect(gaveta).toContainText('Domingo: Sem atendimento');
  });

  test('duas versões: só as etapas que mudaram, com o título, a contagem e as marcas (caso 40)', async ({ page }) => {
    await salvar({ 'regras.cliente': ['Não prometer prazo', 'Não falar de preço'], 'tom.preset': 'proximo' });
    await publicar('Primeira');
    await salvar({ 'regras.cliente': ['Não falar de preço', 'Pedir o nome'], 'tom.preset': 'formal' });
    await publicar('Segunda');
    await page.goto(`/agentes/${id}/versoes`);
    await aguardarCasca(page);
    await page.getByRole('checkbox', { name: 'Marcar a versão 1 para comparar' }).check({ force: true });
    await page.getByRole('checkbox', { name: 'Marcar a versão 2 para comparar' }).check({ force: true });
    await page.getByRole('button', { name: 'Comparar as 2 versões marcadas' }).click();
    const janela = page.getByRole('dialog', { name: 'Versão 1 comparada com a versão 2' });
    await expect(janela.getByRole('heading', { level: 3 })).toHaveText(['Tom de voz: 1 alteração', 'Regras: 1 alteração']);
    const tom = cartao(janela, /^Tom de voz/);
    await expect(tom).toContainText('Alterado');
    await expect(tom).toContainText('Natural e Próximo');
    await expect(tom).toContainText('Formal e Objetivo');
    const regras = cartao(janela, /^Regras/);
    await expect(regras.getByRole('listitem').filter({ hasText: 'Não prometer prazo' }).last()).toContainText('Removido');
    await expect(regras.getByRole('listitem').filter({ hasText: 'Pedir o nome' }).last()).toContainText('Novo');
    // Só mudou de lugar: não é mudança (caso 2).
    await expect(regras).not.toContainText('Não falar de preço');
  });
});

test.describe('revisão final', () => {
  test('primeira publicação: todas as etapas com o que o agente vai usar, sem antes e depois (caso 32), e publica', async ({ page }) => {
    await abrirEditor(page);
    const janela = await abrirRevisao(page);
    await expect(janela.getByText('Esta é a primeira publicação. Confira o que o agente vai usar.')).toBeVisible();
    await expect(cartao(janela, 'Quem é o agente')).toContainText(nome);
    await expect(cartao(janela, 'Horário da equipe')).toContainText('Segunda: 08:00 às 18:00');
    await expect(cartao(janela, 'Regras')).toBeVisible();
    await expect(janela.getByText(/alteraç(ão|ões)$/)).toHaveCount(0);
    await janela.getByRole('button', { name: /^Publicar/ }).click();
    await expect(janela).toBeHidden({ timeout: 30_000 });
    expect((await detalhe()).versaoPublicada.numero).toBe(1);
  });

  test('alterado: as mudanças ficam na etapa delas; "Editar" leva à etapa e, na volta, a revisão relê o rascunho (caso 35)', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'identidade.saudacao': 'Olá! Saudação nova.' });
    await abrirEditor(page);
    let janela = await abrirRevisao(page);
    await expect(cartao(janela, 'Identidade: 1 alteração')).toContainText('Olá! Saudação nova.');
    await expect(cartao(janela, 'Tom de voz')).toContainText('Sem alterações desde a versão 1');
    await janela.getByRole('button', { name: 'Editar: Identidade' }).click();
    await expect(janela).toBeHidden();
    await expect(page.locator('#titulo-etapa')).toHaveText('Identidade');
    // Sem esperar o salvamento automático: a revisão espera por ele antes de ler.
    await page.getByRole('textbox', { name: 'Saudação' }).fill('Olá! Escrita agora no editor.');
    await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toBeEnabled();
    janela = await abrirRevisao(page);
    await expect(cartao(janela, 'Identidade: 1 alteração')).toContainText('Olá! Escrita agora no editor.');
    await expect(janela).not.toContainText('Saudação nova');
  });

  test('nada a publicar: outra aba desfez a mudança; a revisão diz e o botão fica desligado (caso 33)', async ({ page }) => {
    const original = (await detalhe()).config.identidade.saudacao;
    await publicar('Primeira');
    await salvar({ 'identidade.saudacao': 'Olá! Temporária.' });
    await abrirEditor(page);
    await salvar({ 'identidade.saudacao': original });
    const janela = await abrirRevisao(page);
    await expect(janela.getByText('Nada mudou desde a versão 1. Não há o que publicar.')).toBeVisible();
    await expect(janela.getByRole('button', { name: /^Publicar/ })).toBeDisabled();
  });

  test('pendência que impede publicar aparece na etapa dela, com "Editar" (caso 34)', async ({ page }) => {
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal' });
    await abrirEditor(page);
    await salvar({ 'horarios.faixas': [] });
    const pendencia = (await api.get(`/agents/${id}/validation`)).corpo.etapas.find((e: { id: string }) => e.id === 'horarios').pendencias[0].mensagem as string;
    const janela = await abrirRevisao(page);
    await expect(cartao(janela, 'Horário da equipe: 1 alteração')).toContainText(pendencia);
    await expect(cartao(janela, /^Tom de voz/)).not.toContainText(pendencia);
    await expect(janela.getByRole('button', { name: /^Publicar/ })).toBeDisabled();
    await janela.getByRole('button', { name: 'Editar: Horário da equipe' }).click();
    await expect(page.locator('#titulo-etapa')).toHaveText('Horário da equipe');
  });

  test('só a ordem mudou: linha neutra, sem contagem, e dá para publicar (caso 11)', async ({ page }) => {
    await salvar({ 'regras.cliente': ['Regra um', 'Regra dois'] });
    await publicar('Primeira');
    await salvar({ 'regras.cliente': ['Regra dois', 'Regra um'] });
    await abrirEditor(page);
    const janela = await abrirRevisao(page);
    await expect(janela.getByText('A ordem de alguns itens mudou.')).toBeVisible();
    await expect(janela.getByRole('heading', { name: /alteraç(ão|ões)$/ })).toHaveCount(0);
    await expect(janela.getByRole('button', { name: /^Publicar/ })).toBeEnabled();
  });

  test('base: revisão mais nova, e só a troca de revisão ao atualizar (casos 26 e 30)', async ({ page }) => {
    const base = await api.post('/knowledge-bases', { nome: `E2E catálogo ${sufixo()}`, descricao: '', tipo: 'FAQ' });
    expect(base.status, JSON.stringify(base.corpo)).toBe(201);
    const baseId = base.corpo.id as string;
    const daBase = async () => (await api.get(`/knowledge-bases/${baseId}`)).corpo;
    /** Acrescenta um item e espera a base ter outra revisão, já pronta para uso. */
    const pergunta = async (p: string) => {
      const antes = (await daBase()).revisaoAtualId;
      expect((await api.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: p, resposta: 'Resposta de teste.' })).status).toBeLessThan(300);
      await expect.poll(async () => { const b = await daBase(); return b.revisaoAtualId !== antes && b.disponibilidade === 'disponivel'; }, { timeout: 30_000 }).toBe(true);
    };
    try {
      await pergunta('Qual o prazo de entrega?');
      await vincular(baseId);
      await publicar('Com a base');
      await pergunta('Qual o prazo de troca?');
      await salvar({ 'tom.preset': 'formal' });
      await abrirEditor(page);
      let janela = await abrirRevisao(page);
      await expect(cartao(janela, 'Conhecimento')).toContainText('Há uma revisão mais nova desta base.');
      await page.keyboard.press('Escape');
      await vincular(baseId);
      await abrirEditor(page);
      janela = await abrirRevisao(page);
      await expect(cartao(janela, 'Conhecimento: 1 alteração')).toContainText(/revisão \d+ → revisão \d+/);
      await expect(janela).not.toContainText('Há uma revisão mais nova desta base.');
      await expect(janela).not.toContainText('Qual o prazo de troca?');
    } finally {
      await api.post(`/knowledge-bases/${baseId}/archive`, {});
    }
  });

  test('empresa com alterações não publicadas: uma linha, com o link para quem edita (caso 38)', async ({ page }) => {
    const empresa = (await api.get('/tenants/atual/empresa')).corpo;
    test.skip(empresa.temAlteracoes, 'A empresa da Demo Alfa já tem um rascunho não publicado: o teste não mexe nele.');
    const g = await api.patch('/tenants/atual/empresa', { revisaoBase: empresa.rascunho.revisao, diferenciais: `Teste ${sufixo()}` });
    expect(g.status, JSON.stringify(g.corpo)).toBe(200);
    try {
      await abrirEditor(page);
      const janela = await abrirRevisao(page);
      await expect(janela.getByText('Os dados da empresa têm alterações não publicadas.')).toBeVisible();
      await expect(janela.getByRole('link', { name: 'Abrir os dados da empresa' })).toHaveAttribute('href', '/empresa');
    } finally {
      expect((await api.post('/tenants/atual/empresa/discard', {})).status).toBeLessThan(300);
    }
  });

  test('restaurar a versão 1: a revisão mostra o que muda em relação à vigente (caso 41)', async ({ page }) => {
    await salvar({ 'tom.preset': 'proximo' });
    await publicar('Primeira');
    await salvar({ 'tom.preset': 'formal' });
    await publicar('Segunda');
    const r = await api.post(`/agents/${id}/versions/1/restore`, { revisaoBase: (await detalhe()).revisaoRascunho });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    await abrirEditor(page);
    const janela = await abrirRevisao(page);
    const tom = cartao(janela, 'Tom de voz: 1 alteração');
    await expect(tom.locator('.u-agente-diferencas__de')).toContainText('Formal e Objetivo');
    await expect(tom.locator('.u-agente-diferencas__para')).toContainText('Natural e Próximo');
  });

  test('a revisão não carregou: avisa, e a publicação continua possível', async ({ page }) => {
    await page.route('**/review', (rota) => rota.fulfill({ status: 500, contentType: 'application/json', body: '{"codigo":"ERRO_INTERNO","mensagem":"Falha simulada"}' }));
    await abrirEditor(page);
    const janela = await abrirRevisao(page);
    await expect(janela.getByText('Não foi possível carregar a revisão. Você ainda pode publicar.')).toBeVisible();
    await janela.getByRole('button', { name: /^Publicar/ }).click();
    await expect(janela).toBeHidden({ timeout: 30_000 });
  });
});
