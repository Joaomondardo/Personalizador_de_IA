// QA 19/12, item 2: "Adicionar uma base" na etapa Conhecimento mostra o motivo quando a base não tem itens prontos.
// A lista de bases é simulada na rede do navegador (erro e processamento não dá para forçar de forma estável na demonstração).
// Textos aprovados pelo João em 21/12: "Esta base tem itens com erro...", "Os itens ainda estão sendo processados...", "Adicione pelo menos um item...".
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, limparSobrasE2E, linkDeEntrada, sufixo, type ClienteApi } from './ajudantes';

test.describe.configure({ mode: 'serial' });

const base = (id: string, nome: string, extra: Record<string, unknown>) => ({
  id, nome, descricao: '', tipo: 'FAQ', quantidadeItens: 1, itensProntos: 0, itensProcessando: 0, itensComErro: 0, tamanhoBytes: 10,
  disponibilidade: 'vazia', numeroRevisao: null, revisaoAtualId: null, arquivada: false, arquivadaEm: null, criadoEm: '2026-12-19T10:00:00Z', atualizadoEm: '2026-12-19T10:00:00Z', ...extra,
});

const CASOS = [
  { id: '11111111-1111-4111-8111-111111111111', nome: 'Base com erro', extra: { itensComErro: 1, quantidadeItens: 1 }, texto: 'Esta base tem itens com erro. Abra a base para ver o motivo.' },
  { id: '22222222-2222-4222-8222-222222222222', nome: 'Base processando', extra: { itensProcessando: 1, disponibilidade: 'processando' }, texto: 'Os itens ainda estão sendo processados. Aguarde alguns instantes.' },
  { id: '33333333-3333-4333-8333-333333333333', nome: 'Base vazia', extra: { quantidadeItens: 0, tamanhoBytes: 0 }, texto: 'Adicione pelo menos um item à base antes de vinculá-la.' },
];

test.describe('QA 19/12: botão Adicionar da base desativado com motivo', () => {
  let api: ClienteApi;
  let agenteId: string | undefined;

  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
  });
  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    await limparSobrasE2E(api);
  });

  test('erro, processando e vazia: botão desativado, motivo visível ligado por aria-describedby e link "Abrir base"', async ({ page }) => {
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
    const agente = await criarAgenteRascunho(api, `E2E motivo base ${sufixo()}`);
    agenteId = agente.id;
    await page.route(/\/knowledge-bases(\?[^/]*)?$/, async (rota) => {
      if (rota.request().method() !== 'GET') return rota.fallback();
      await rota.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CASOS.map((c) => base(c.id, c.nome, c.extra))) });
    });
    await page.goto(linkDeEntrada('alfa', { pessoaId: 'e2e-motivo-base', pessoaNome: 'Pessoa do Motivo' }));
    await aguardarCasca(page);
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: /Conhecimento/ }).click();
    for (const c of CASOS) {
      const cartao = page.getByRole('listitem').filter({ hasText: c.nome });
      const botao = cartao.getByRole('button', { name: `Adicionar a base ${c.nome}` });
      await expect(botao).toBeDisabled();
      const motivo = cartao.getByText(c.texto);
      await expect(motivo).toBeVisible();
      const idMotivo = await botao.getAttribute('aria-describedby');
      expect(idMotivo).toBe(`motivo-base-${c.id}`);
      await expect(page.locator(`#${idMotivo}`)).toContainText(c.texto);
      await expect(cartao.getByRole('link', { name: 'Abrir base' })).toHaveAttribute('href', `/bases/${c.id}`);
    }
  });
});
