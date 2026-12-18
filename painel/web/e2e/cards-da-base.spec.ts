// E3.1: cards da base na etapa Conhecimento do agente e na tela da base, com capturas (Downloads/etapa4-capturas/cards-base).
// Agente do catálogo "Financeiro" (cards do seed): os cards aparecem na etapa, "Adicionar conteúdo" abre a base com o card em foco,
// a pergunta nova fica marcada no card e, com a revisão nova vinculada, o card passa a "Com conteúdo".
import { join } from 'node:path';
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, limparSobrasE2E, linkDeEntrada, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'cards-base');
const CARD = 'Como atender cada pedido';

test.describe.configure({ mode: 'serial' });

/** Espera todos os itens da base ficarem prontos (o processamento é em segundo plano). */
async function itensProntos(api: ClienteApi, baseId: string): Promise<Array<{ status: string; cardId?: string | null; pergunta: string | null }>> {
  let itens: Array<{ status: string; cardId?: string | null; pergunta: string | null }> = [];
  await expect
    .poll(async () => {
      itens = (await api.get(`/knowledge-bases/${baseId}`)).corpo.itens ?? [];
      return itens.length > 0 && itens.every((i) => i.status === 'PRONTO');
    }, { timeout: 30_000 })
    .toBe(true);
  return itens;
}

test.describe('E3.1: cards da base', () => {
  let api: ClienteApi;
  let agenteId: string | undefined;
  let baseId: string | undefined;

  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
  });

  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    if (baseId) await api.post(`/knowledge-bases/${baseId}/archive`, {});
    await limparSobrasE2E(api);
  });

  test('etapa Conhecimento mostra os cards; o conteúdo entra pela base com o card em foco', async ({ page }) => {
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    // Agente do catálogo com cards e uma base já com conteúdo (a base sem conteúdo não pode ser vinculada).
    const perfis = await api.get('/profiles');
    const financeiro = perfis.corpo.itens.find((p: { nome: string }) => p.nome === 'Financeiro');
    expect(financeiro, 'agente "Financeiro" do catálogo do seed').toBeTruthy();
    const nome = `E2E cards ${sufixo()}`;
    const criado = await api.post('/agents', { perfilId: financeiro.id, nome });
    expect(criado.status).toBe(201);
    agenteId = criado.corpo.id as string;
    const base = await api.post('/knowledge-bases', { nome: `E2E base cards ${sufixo()}`, descricao: 'Criada pelo teste dos cards.', tipo: 'FAQ' });
    expect(base.status).toBe(201);
    baseId = base.corpo.id as string;
    expect((await api.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: 'Qual o horário do financeiro?', resposta: 'De segunda a sexta, das 8h às 18h.' })).status).toBeLessThan(300);
    await itensProntos(api, baseId);
    const det = await api.get(`/agents/${agenteId}`);
    expect((await api.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId }], revisaoBase: det.corpo.revisaoRascunho })).status).toBe(200);

    await page.goto(linkDeEntrada('alfa', { pessoaId: 'e2e-cards', pessoaNome: 'Pessoa dos Cards' }));
    await aguardarCasca(page);
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Conhecimento/ }).click();
    const cards = page.getByRole('region', { name: 'O que o agente precisa saber' });
    await expect(cards).toBeVisible();
    const cartao = cards.getByRole('listitem').filter({ hasText: CARD });
    await expect(cartao.getByText('Falta preencher')).toBeVisible();
    await expect(cards.getByText(/0 de \d+ cards obrigatórios com conteúdo/)).toBeVisible();
    await cartao.getByText('Como preencher').click();
    await page.screenshot({ path: join(PASTA, 'etapa-conhecimento-cards.png'), fullPage: true });

    // Tela da base aberta pelo card: o card fica em foco e a pergunta nova vai para ele.
    await cartao.getByRole('link', { name: `Adicionar conteúdo ao card ${CARD}` }).click();
    await expect(page).toHaveURL(new RegExp(`/bases/${baseId}\\?agente=`));
    await expect(page.getByText(`Conteúdo para o card "${CARD}"`)).toBeVisible();
    await page.screenshot({ path: join(PASTA, 'base-com-card-em-foco.png'), fullPage: true });
    await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).first().click();
    const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
    await expect(modal.getByText(`Este conteúdo vai para o card ${CARD}.`)).toBeVisible();
    await modal.getByRole('textbox', { name: /^Pergunta/ }).fill('Como peço a segunda via do boleto?');
    await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Informe o CPF ou CNPJ e o mês do boleto.');
    await page.screenshot({ path: join(PASTA, 'modal-pergunta-do-card.png'), fullPage: true });
    await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(modal).toBeHidden();
    const itens = await itensProntos(api, baseId);
    expect(itens.find((i) => i.pergunta === 'Como peço a segunda via do boleto?')?.cardId).toBeTruthy();

    // Com a revisão nova vinculada (sem revisaoId = a atual), o card passa a ter conteúdo.
    const atual = await api.get(`/agents/${agenteId}`);
    expect((await api.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId }], revisaoBase: atual.corpo.revisaoRascunho })).status).toBe(200);
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Conhecimento/ }).click();
    await expect(page.getByRole('region', { name: 'O que o agente precisa saber' }).getByRole('listitem').filter({ hasText: CARD }).getByText('Com conteúdo')).toBeVisible();
    await page.screenshot({ path: join(PASTA, 'etapa-conhecimento-card-preenchido.png'), fullPage: true });
  });
});
