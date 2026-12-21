// Frente F (G5 do Ruda): a etapa "Modelo de IA" em 3 faixas. O cliente vê Econômica, Equilibrada e Avançada, nunca o nome do modelo nem o
// nível de raciocínio; a Upp muda a tabela de faixas na tela do provedor, sem deploy. Dados do seed (demonstração): o provedor "Demonstração"
// aponta Econômica -> demo-economico, Equilibrada -> demo e Avançada -> demo-avancado. O agente "Atendimento geral" nasce no modelo `demo`
// (Equilibrada, que também é a faixa recomendada do perfil).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, irParaEtapa, limparSobrasE2E, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const NOME_DO_GRUPO = 'Faixa do Modelo de IA do agente';

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
});

test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
});

/** Abre o editor de um agente novo na etapa "Modelo de IA". */
async function abrirModeloDeIA(page: Page, grupo = NOME_DO_GRUPO): Promise<string> {
  const a = await criarAgenteRascunho(api, `E2E faixas ${sufixo()}`);
  criados.push(a.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${a.id}`);
  await aguardarCasca(page);
  // Agente novo: as etapas abrem em ordem (esteira do #40). O ajudante avança com o "Próxima etapa" e o "Estou ciente".
  await irParaEtapa(page, 'Modelo de IA');
  await expect(page.getByRole('group', { name: grupo })).toBeVisible();
  return a.id;
}

const modeloGravado = async (id: string) => (await api.get(`/agents/${id}`)).corpo.config.ia.modelo as string;

test.describe('cliente: escolha por faixa', () => {
  test.beforeEach(async ({ context }) => {
    await entrarComo(context, 'alfa');
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
  });

  test('vê só as 3 faixas, com a do agente marcada e a recomendada com selo; nenhum nome de modelo nem nível de raciocínio', async ({ page }) => {
    await abrirModeloDeIA(page);
    const grupo = page.getByRole('group', { name: NOME_DO_GRUPO });
    await expect(grupo.getByRole('radio')).toHaveCount(3);
    for (const nome of ['Econômica', 'Equilibrada', 'Avançada']) await expect(grupo.getByRole('radio', { name: new RegExp(nome) })).toBeVisible();
    // O modelo `demo` é a faixa Equilibrada; a recomendada do perfil também.
    await expect(grupo.getByRole('radio', { name: /Equilibrada/ })).toBeChecked();
    await expect(grupo.getByText('Recomendado')).toHaveCount(1);
    await expect(grupo.locator('label.u-radiocard', { hasText: 'Equilibrada' }).getByText('Recomendado')).toBeVisible();
    // Nome do modelo, nível de raciocínio e os ajustes finos são da Upp.
    const cartao = page.locator('section.u-editor__cartao');
    for (const texto of [/demo-/i, /Modelo de demonstração/, /Nível de raciocínio/, /Temperatura/, /Usar instruções adicionais/, /Limitar o consumo/, /Modelo de formatação/]) {
      await expect(cartao.getByText(texto)).toHaveCount(0);
    }
  });

  test('escolher uma faixa mais cara grava na hora; uma mais barata que a recomendada pede o "Estou ciente" antes', async ({ page }) => {
    const id = await abrirModeloDeIA(page);
    const grupo = page.getByRole('group', { name: NOME_DO_GRUPO });
    expect(await modeloGravado(id)).toBe('demo');

    await grupo.locator('label.u-radiocard', { hasText: 'Avançada' }).click();
    await expect.poll(() => modeloGravado(id)).toBe('demo-avancado');
    await expect(page.getByText('Antes de continuar, veja o que pode acontecer com o atendimento:')).toHaveCount(0);

    // Econômica é mais barata que a recomendada (Equilibrada): o aviso aparece, o botão já marca a faixa clicada (QA de 21/12, achado 7)
    // e nada é gravado até o "Estou ciente".
    await grupo.locator('label.u-radiocard', { hasText: 'Econômica' }).click();
    await expect(page.getByText('Antes de continuar, veja o que pode acontecer com o atendimento:')).toBeVisible();
    await expect(page.getByText(/custa menos do que a recomendada para este agente \(Equilibrada\)/)).toBeVisible();
    // Convive com o "Estou ciente" da esteira (#40): na etapa Modelo de IA há um aviso só, com um botão só.
    await expect(page.getByText('Antes de continuar, veja o que pode acontecer com o atendimento:')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Estou ciente' })).toHaveCount(1);
    await expect(grupo.getByRole('radio', { name: /Econômica/ })).toBeChecked();
    await expect(page.getByText('A faixa Econômica só passa a valer depois do "Estou ciente".')).toBeVisible();
    await page.waitForTimeout(600);
    expect(await modeloGravado(id)).toBe('demo-avancado');
    await page.getByRole('button', { name: 'Estou ciente' }).click();
    await expect.poll(() => modeloGravado(id)).toBe('demo-economico');
    await expect(grupo.getByRole('radio', { name: /Econômica/ })).toBeChecked();
    await expect(page.getByText('Antes de continuar, veja o que pode acontecer com o atendimento:')).toHaveCount(0);

    // Voltar para a recomendada (mais cara que a atual) não pede aviso.
    await grupo.locator('label.u-radiocard', { hasText: 'Equilibrada' }).click();
    await expect.poll(() => modeloGravado(id)).toBe('demo');
    await expect(page.getByText('Antes de continuar, veja o que pode acontecer com o atendimento:')).toHaveCount(0);
  });

  test('no aviso, "usar a faixa recomendada" aplica a Equilibrada em vez da mais barata', async ({ page }) => {
    const id = await abrirModeloDeIA(page);
    const grupo = page.getByRole('group', { name: NOME_DO_GRUPO });
    await grupo.locator('label.u-radiocard', { hasText: 'Avançada' }).click();
    await expect.poll(() => modeloGravado(id)).toBe('demo-avancado');
    await grupo.locator('label.u-radiocard', { hasText: 'Econômica' }).click();
    await page.getByRole('button', { name: /usar a faixa recomendada \(Equilibrada\)/ }).click();
    await expect.poll(() => modeloGravado(id)).toBe('demo');
    await expect(grupo.getByRole('radio', { name: /Equilibrada/ })).toBeChecked();
  });

  test('agente com configuração que não bate com nenhuma faixa: "Configuração definida pela Upp", e o cliente escolhe uma faixa', async ({ page }) => {
    // A Upp muda a tabela (simulada na resposta): o modelo que o agente usa deixa de ser de alguma faixa.
    await page.route('**/api/providers/disponiveis', async (rota) => {
      const real = await (await rota.fetch()).json();
      const itens = real.itens.map((p: { tipo: string; faixas: Record<string, { modelo: string; esforco: string | null }> | null }) =>
        p.tipo === 'demonstracao' && p.faixas ? { ...p, faixas: { ...p.faixas, equilibrada: { modelo: 'demo-avancado', esforco: null } } } : p,
      );
      await rota.fulfill({ json: { itens } });
    });
    const id = await abrirModeloDeIA(page);
    const grupo = page.getByRole('group', { name: NOME_DO_GRUPO });
    await expect(page.getByText('Configuração definida pela Upp. Escolha uma faixa se quiser trocar.')).toBeVisible();
    for (const r of await grupo.getByRole('radio').all()) await expect(r).not.toBeChecked();
    // Nada mudou no agente só por abrir a tela.
    expect(await modeloGravado(id)).toBe('demo');
    await grupo.locator('label.u-radiocard', { hasText: 'Avançada' }).click();
    await expect.poll(() => modeloGravado(id)).toBe('demo-avancado');
    await expect(page.getByText('Configuração definida pela Upp. Escolha uma faixa se quiser trocar.')).toHaveCount(0);
  });

  test('provedor sem tabela de faixas: o cliente volta aos cartões por modelo', async ({ page }) => {
    await page.route('**/api/providers/disponiveis', async (rota) => {
      const real = await (await rota.fetch()).json();
      await rota.fulfill({ json: { itens: real.itens.map((p: object) => ({ ...p, faixas: null })) } });
    });
    await abrirModeloDeIA(page, 'Modelo de IA do agente');
    await expect(page.getByRole('group', { name: NOME_DO_GRUPO })).toHaveCount(0);
  });

  test('no celular as faixas cabem na tela, sem rolagem para os lados', async ({ page }) => {
    await abrirModeloDeIA(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('group', { name: NOME_DO_GRUPO })).toBeVisible();
    const largura = await page.evaluate(() => ({ rolagem: document.documentElement.scrollWidth, janela: window.innerWidth }));
    expect(largura.rolagem).toBeLessThanOrEqual(largura.janela);
  });
});

test.describe('Upp: tabela de faixas na tela do provedor', () => {
  test('a Upp muda para onde a faixa aponta; o cliente passa a ver a nova tabela e a tabela volta ao que era', async ({ page, context }) => {
    test.setTimeout(120_000);
    const upp = await clienteApi('upp');
    const lista = (await upp.get('/providers')).corpo.itens as Array<{ id: string; nome: string; tipo: string; faixas: Record<string, { modelo: string; esforco: string | null }> | null }>;
    const openai = lista.find((p) => p.tipo === 'openai' && p.nome === 'OpenAI');
    test.skip(!openai?.faixas, 'O OpenAI do seed nao tem a tabela de faixas.');
    const original = openai!.faixas!;
    try {
      await entrarComo(context, 'upp');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/provedores');
      await aguardarCasca(page);
      await page.getByRole('button', { name: 'Editar OpenAI' }).click();
      const gaveta = page.getByRole('dialog');
      await expect(gaveta.getByText('Faixas do Modelo de IA')).toBeVisible();
      // As três faixas aparecem, cada uma com um modelo e um raciocínio.
      for (const f of ['Econômica', 'Equilibrada', 'Avançada']) await expect(gaveta.getByRole('combobox', { name: `Modelo da faixa ${f}` })).toBeVisible();
      // Avançada: raciocínio Alto.
      const raciocinio = gaveta.getByRole('combobox', { name: 'Raciocínio da faixa Avançada' });
      await raciocinio.scrollIntoViewIfNeeded();
      await raciocinio.click();
      await page.getByRole('option', { name: 'Alto', exact: true }).click();
      await gaveta.getByRole('button', { name: 'Salvar' }).click();
      await expect(page.getByText('Provedor atualizado.')).toBeVisible();

      const depois = ((await upp.get('/providers')).corpo.itens as typeof lista).find((p) => p.id === openai!.id)!;
      expect(depois.faixas!.avancada).toEqual({ modelo: original.avancada.modelo, esforco: 'high' });
      expect(depois.faixas!.economica).toEqual(original.economica);
      // O cliente já enxerga a tabela nova.
      const cliente = ((await api.get('/providers/disponiveis')).corpo.itens as typeof lista).find((p) => p.id === openai!.id)!;
      expect(cliente.faixas!.avancada.esforco).toBe('high');
    } finally {
      await upp.patch(`/providers/${openai!.id}`, { faixas: original });
    }
    const restaurado = ((await upp.get('/providers')).corpo.itens as typeof lista).find((p) => p.id === openai!.id)!;
    expect(restaurado.faixas).toEqual(original);
  });

  test('faixa que aponta para um modelo desmarcado é recusada na tela, sem chamar a API', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 900 });
    let escritas = 0;
    page.on('request', (r) => {
      if (r.method() === 'PATCH' && /\/api\/providers\//.test(r.url())) escritas += 1;
    });
    await page.goto('/provedores');
    await aguardarCasca(page);
    await page.getByRole('button', { name: 'Editar OpenAI' }).click();
    const gaveta = page.getByRole('dialog');
    await expect(gaveta.getByText('Faixas do Modelo de IA')).toBeVisible();
    // Desmarca o GPT-5: a faixa Avançada (que aponta para ele) deixa de fechar.
    await gaveta.getByText('Mais capaz, com raciocínio. Custo mais alto.').click();
    await gaveta.getByRole('button', { name: 'Salvar' }).click();
    await expect(gaveta.getByText('Escolha um dos modelos marcados acima.').first()).toBeVisible();
    expect(escritas).toBe(0);
  });
});
