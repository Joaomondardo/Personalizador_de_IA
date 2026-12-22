// QA 19/12, item 4: o card "Produtos e serviços" não pede de novo o que já foi escrito na etapa "Produtos e serviços" (empresa.produtos),
// e os outros cards obrigatórios ganham "Adicionar resposta" (diálogo de pergunta e resposta, sem sair do editor).
// Textos aprovados pelo João em 21/12: "Preenchido na etapa Produtos e serviços" e "Criamos a base ... para este agente."
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, arquivarAgente, irParaEtapa, clienteApi, limparSobrasE2E, linkDeEntrada, sufixo, type ClienteApi } from './ajudantes';

test.describe.configure({ mode: 'serial' });

test.describe('QA 19/12: cards Produtos e serviços e Adicionar resposta', () => {
  let api: ClienteApi;
  let agenteId: string | undefined;
  let produtosOriginais = '';
  const bases: string[] = [];

  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
    produtosOriginais = ((await api.get('/tenants/atual/dados')).corpo?.produtos as string | undefined) ?? '';
  });
  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    for (const id of bases) await api.post(`/knowledge-bases/${id}/archive`, {});
    await api.patch('/tenants/atual/dados', { produtos: produtosOriginais });
    await limparSobrasE2E(api);
  });

  test('API: texto em empresa.produtos preenche o card e tira a pendência; sem texto ele volta a pedir', async () => {
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
    expect((await api.patch('/tenants/atual/dados', { produtos: '' })).status).toBeLessThan(300);
    const perfis = await api.get('/profiles');
    const sdr = perfis.corpo.itens.find((p: { nome: string }) => p.nome === 'SDR');
    expect(sdr, 'agente "SDR" do catálogo do seed').toBeTruthy();
    const criado = await api.post('/agents', { perfilId: sdr.id, nome: `E2E produtos ${sufixo()}` });
    expect(criado.status).toBe(201);
    agenteId = criado.corpo.id as string;
    const cardsDe = async () => ((await api.get(`/agents/${agenteId}`)).corpo.conhecimento.cards as Array<{ id: string; preenchido: boolean; preenchidoPelaEmpresa?: boolean }>);
    const pendentes = async () => ((await api.get(`/agents/${agenteId}/validation`)).corpo.etapas as Array<{ pendencias: Array<{ codigo: string; referencia?: string }> }>).flatMap((e) => e.pendencias).filter((p) => p.codigo === 'CARD_BASE_OBRIGATORIO').map((p) => p.referencia);

    expect(await pendentes()).toContain('produtos-servicos');
    expect((await cardsDe()).find((c) => c.id === 'produtos-servicos')).toMatchObject({ preenchido: false });

    expect((await api.patch('/tenants/atual/dados', { produtos: 'Colchões de molas e ortopédicos.' })).status).toBeLessThan(300);
    expect((await cardsDe()).find((c) => c.id === 'produtos-servicos')).toMatchObject({ preenchido: true, preenchidoPelaEmpresa: true });
    const depois = await pendentes();
    expect(depois).not.toContain('produtos-servicos');
    expect(depois).toContain('regioes-atendidas');

    expect((await api.patch('/tenants/atual/dados', { produtos: '   ' })).status).toBeLessThan(300);
    expect(await pendentes()).toContain('produtos-servicos');
    expect((await api.patch('/tenants/atual/dados', { produtos: 'Colchões de molas e ortopédicos.' })).status).toBeLessThan(300);
  });

  test('tela: card Produtos e serviços mostra "Editar"; "Adicionar resposta" cria e vincula a base quando não há nenhuma', async ({ page }) => {
    test.skip(!agenteId, 'Depende do teste da API.');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(linkDeEntrada('alfa', { pessoaId: 'e2e-cards-produtos', pessoaNome: 'Pessoa dos Produtos' }));
    await aguardarCasca(page);
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await irParaEtapa(page, 'Conhecimento');
    const cards = page.getByRole('region', { name: 'O que o agente precisa saber' });
    const produtos = cards.getByRole('listitem').filter({ hasText: 'Produtos e serviços' }).first();
    await expect(produtos.getByText('Preenchido na etapa Produtos e serviços')).toBeVisible();
    await expect(produtos.getByRole('button', { name: 'Adicionar resposta ao card Produtos e serviços' })).toHaveCount(0);

    const regioes = cards.getByRole('listitem').filter({ hasText: 'Regiões atendidas' });
    // Cancelar o diálogo não cria base nem vínculo.
    const basesAntes = ((await api.get('/knowledge-bases')).corpo as unknown[]).length;
    await regioes.getByRole('button', { name: 'Adicionar resposta ao card Regiões atendidas' }).click();
    const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
    await modal.getByRole('button', { name: 'Cancelar' }).click();
    await expect(modal).toBeHidden();
    expect(((await api.get('/knowledge-bases')).corpo as unknown[]).length).toBe(basesAntes);
    expect((await api.get(`/agents/${agenteId}`)).corpo.conhecimento.vinculos).toHaveLength(0);

    await regioes.getByRole('button', { name: 'Adicionar resposta ao card Regiões atendidas' }).click();
    expect(((await api.get('/knowledge-bases')).corpo as unknown[]).length).toBe(basesAntes);
    await expect(modal.getByText('Este conteúdo vai para o card Regiões atendidas.')).toBeVisible();
    await modal.getByRole('textbox', { name: /^Pergunta/ }).fill('Quais cidades vocês atendem?');
    await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Atendemos a capital e a região metropolitana.');
    await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByText(/Criamos a base "Informações de .+" para este agente\./)).toBeVisible();
    const lista = (await api.get(`/agents/${agenteId}`)).corpo.conhecimento.vinculos as Array<{ baseId: string; baseNome: string }>;
    expect(lista).toHaveLength(1);
    expect(lista[0]!.baseNome).toMatch(/^Informações de /);
    bases.push(lista[0]!.baseId);

    // Com a base vinculada, a próxima resposta vai para ela (sem criar outra).
    // Esteira por agente (21/12): no SDR, o outro card obrigatório que recebe resposta é o próprio Regiões atendidas.
    await regioes.getByRole('button', { name: 'Adicionar resposta ao card Regiões atendidas' }).click();
    await modal.getByRole('textbox', { name: /^Pergunta/ }).fill('Vocês atendem o interior?');
    await modal.getByRole('textbox', { name: /^Resposta/ }).fill('Atendemos as cidades da região metropolitana.');
    await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(modal).toBeHidden();
    const basesDepois = (await api.get(`/agents/${agenteId}`)).corpo.conhecimento.vinculos as unknown[];
    expect(basesDepois).toHaveLength(1);

    // "Editar" leva à etapa Produtos e serviços. Depois de salvar, o editor recarrega o agente e redesenha os cards:
    // espera o botão voltar à tela antes de clicar (sob carga, o clique direto estourava o tempo).
    // Em algumas rodadas o editor volta para a primeira etapa ao recarregar o agente depois de criar a base: reabre o Conhecimento.
    await irParaEtapa(page, 'Conhecimento');
    const editar = produtos.getByRole('button', { name: /Editar Produtos e serviços/ });
    await expect(editar).toBeVisible({ timeout: 15_000 });
    await editar.click();
    await expect(page.getByRole('heading', { name: 'Produtos e serviços' }).first()).toBeVisible();
  });
});
