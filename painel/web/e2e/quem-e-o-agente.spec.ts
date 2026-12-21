// "Quem é o agente" e o objetivo (DEV-364 + Frente P, perguntas por agente; passos 1 e 2 da esteira, G4): a primeira etapa do editor mostra
// o agente do catálogo e o nome; a etapa seguinte (o objetivo) mostra a escolha do objetivo na lista da Upp e, depois de escolher, os
// exemplos e UM CAMPO POR PERGUNTA do objetivo (texto curto, sim ou não, escolha).
// Nenhuma pergunta é obrigatória; "Detalhes do objetivo" saiu. Para não depender do que está no banco de desenvolvimento, os testes criam
// o próprio perfil de catálogo (como a Upp, pela API), liberam para todas as empresas e o desativam no fim.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { join } from 'node:path';
import { aguardarCasca, arquivarAgente, PASTA_EVIDENCIAS, clienteApi, entrarComo, linkDeEntrada, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let upp: ClienteApi;
let definicao: Record<string, unknown>;
let perfilId = '';
const criados: string[] = [];
const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
// O cartão da etapa inteiro (a página rola por dentro, então a captura de tela cheia cortaria o fim da etapa).
const foto = (page: Page, nome: string) => page.locator('section.u-editor__cartao').screenshot({ path: join(PASTA_EVIDENCIAS, 'quem-e-o-agente', `${nome}.png`) });

const PERGUNTA_TEXTO = 'Quem o agente deve priorizar?';
const PERGUNTA_CURTA = 'Em uma palavra, qual é o foco?';
const PERGUNTA_PRECO = 'O agente pode passar preço?';
const PERGUNTA_ESCOLHA = 'Qual período o resumo cobre?';
const INSTRUCAO_SIM = 'Pode informar preço, mas só os que estiverem na base de conhecimento.';
const INSTRUCAO_NAO = 'Não informe preço: a equipe comercial passa o valor.';

const OBJETIVOS = [
  {
    id: 'qualificar',
    titulo: 'Qualificar contatos',
    descricao: 'Entende o interesse e passa para a equipe.',
    exemplos: ['Pergunta o que a pessoa procura.'],
    perguntas: [
      { id: 'foco', texto: PERGUNTA_TEXTO, tipo: 'texto' },
      { id: 'palavra', texto: PERGUNTA_CURTA, tipo: 'texto', limite: 20 },
      { id: 'passa-preco', texto: PERGUNTA_PRECO, tipo: 'sim_nao', instrucaoSim: INSTRUCAO_SIM, instrucaoNao: INSTRUCAO_NAO },
      { id: 'periodo', texto: PERGUNTA_ESCOLHA, tipo: 'escolha', opcoes: ['Do dia', 'Da semana', 'Do mês'] },
    ],
  },
  {
    id: 'vender',
    titulo: 'Vender',
    descricao: 'Conduz a venda até o aceite.',
    exemplos: [],
    // Mesmo id da pergunta de texto do outro objetivo: a resposta acompanha a troca; as demais saem.
    perguntas: [{ id: 'foco', texto: 'Qual é o foco da venda?', tipo: 'texto' }],
  },
  { id: 'sem-perguntas', titulo: 'Só conversar', descricao: 'Sem perguntas.', exemplos: [], perguntas: [] },
];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const { 'objetivo.descricao': _d, ...permissoes } = base.permissoes as Record<string, string>;
  definicao = {
    ...base,
    nome: `ZZ E2E perguntas ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    objetivos: OBJETIVOS,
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

async function novoAgente(page: Page): Promise<string> {
  const r = await api.post('/agents', { perfilId, nome: `E2E quem ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${r.corpo.id}`);
  await aguardarCasca(page);
  await expect(etapa(page, /Quem é/)).toHaveAttribute('aria-current', 'step');
  // O agente do catálogo fica no passo 1; o objetivo e as perguntas, na etapa seguinte (passo 2).
  await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toBeVisible();
  await abrirObjetivo(page);
  return r.corpo.id as string;
}

async function abrirObjetivo(page: Page) {
  await etapa(page, /Objetivo/).click();
  await expect(etapa(page, /Objetivo/)).toHaveAttribute('aria-current', 'step');
  // O id `qualificar` é do SDR: o título do passo 2 é o da esteira para esse agente.
  await expect(page.getByRole('heading', { level: 2, name: 'O que o seu SDR precisa conseguir?' })).toBeVisible();
}

const salvou = (page: Page, id: string) => page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH' && r.ok());
const respostasNaApi = async (id: string) => (await api.get(`/agents/${id}`)).corpo.config.objetivo.respostas as Record<string, unknown>;

async function escolherObjetivo(page: Page, id: string, titulo: string) {
  const resposta = salvou(page, id);
  const objetivo = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio', { name: new RegExp(titulo) });
  // Logo depois de abrir o editor, as pendências chegam e o aviso da etapa empurra a lista de objetivos para baixo. Um clique dado
  // nesse instante cai fora do botão e não marca nada ("Clicking the checkbox did not change its state"). Repete até marcar.
  await expect(async () => objetivo.check({ force: true, timeout: 2_000 })).toPass();
  await resposta;
}

test('escolhe o objetivo na lista e aparece um campo por pergunta, nenhum obrigatório; não existe mais "Detalhes do objetivo"', async ({ page }) => {
  const id = await novoAgente(page);
  await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toHaveCount(0);
  const grupo = page.getByRole('group', { name: /Escolha o que este agente/ });
  await expect(grupo.getByRole('radio')).toHaveCount(OBJETIVOS.length);
  // Antes de escolher: nenhuma pergunta e nenhum campo de detalhes.
  await expect(page.getByRole('heading', { name: 'Perguntas sobre o objetivo' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toHaveCount(0);
  await foto(page, '1-vazio');

  await escolherObjetivo(page, id, 'Qualificar contatos');
  await expect(page.getByText('Exemplos:', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Perguntas sobre o objetivo' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: new RegExp(PERGUNTA_TEXTO) })).toBeVisible();
  await expect(page.getByRole('textbox', { name: new RegExp(PERGUNTA_CURTA) })).toBeVisible();
  const preco = page.getByRole('group', { name: PERGUNTA_PRECO });
  await expect(preco.getByRole('radio')).toHaveCount(2);
  const periodo = page.getByRole('group', { name: PERGUNTA_ESCOLHA });
  await expect(periodo.getByRole('radio')).toHaveCount(3);
  await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toHaveCount(0);
  // O texto curto mostra o limite da pergunta: 300 por padrão, 20 na que a Upp limitou.
  await expect(page.getByText('0/300')).toBeVisible();
  await expect(page.getByText('0/20')).toBeVisible();
  await foto(page, '2-escolhido');

  // Nenhuma é obrigatória: a etapa não acusa pendência de resposta.
  const v = await api.get(`/agents/${id}/validation`);
  const doObjetivo = (v.corpo.etapas as Array<{ id: string; pendencias: Array<{ codigo: string; campo?: string }> }>).find((e) => e.id === 'objetivo');
  expect(doObjetivo?.pendencias.filter((p) => p.campo === 'objetivo.respostas')).toEqual([]);
  expect(await respostasNaApi(id)).toEqual({});
  // As orientações da Upp para o sim e o não não chegam à tela do cliente.
  await expect(page.getByText(INSTRUCAO_SIM)).toHaveCount(0);
  await expect(page.getByText(INSTRUCAO_NAO)).toHaveCount(0);
  const perfil = (await api.get(`/agents/${id}`)).corpo.perfil;
  expect(JSON.stringify(perfil)).not.toContain('instrucaoSim');
  expect(JSON.stringify(perfil)).not.toContain(INSTRUCAO_SIM);
});

test('responde cada tipo de pergunta, salva sozinho e as respostas continuam depois de recarregar', async ({ page }) => {
  const id = await novoAgente(page);
  await escolherObjetivo(page, id, 'Qualificar contatos');

  let resposta = salvou(page, id);
  await page.getByRole('textbox', { name: new RegExp(PERGUNTA_TEXTO) }).fill('  Quem pede orçamento para entrega na região.  ');
  await resposta;
  resposta = salvou(page, id);
  await page.getByRole('group', { name: PERGUNTA_PRECO }).getByRole('radio', { name: 'Não' }).check({ force: true });
  await resposta;
  resposta = salvou(page, id);
  await page.getByRole('group', { name: PERGUNTA_ESCOLHA }).getByRole('radio', { name: 'Da semana' }).check({ force: true });
  await resposta;

  // O servidor guarda o texto sem os espaços das pontas, "não" como falso e a opção escolhida.
  expect(await respostasNaApi(id)).toEqual({ foco: 'Quem pede orçamento para entrega na região.', 'passa-preco': false, periodo: 'op-2' }); // PR T1: guarda o id de "Da semana"

  await page.reload();
  await aguardarCasca(page);
  await abrirObjetivo(page);
  await expect(page.getByRole('textbox', { name: new RegExp(PERGUNTA_TEXTO) })).toHaveValue('Quem pede orçamento para entrega na região.');
  await expect(page.getByRole('group', { name: PERGUNTA_PRECO }).getByRole('radio', { name: 'Não' })).toBeChecked();
  await expect(page.getByRole('group', { name: PERGUNTA_ESCOLHA }).getByRole('radio', { name: 'Da semana' })).toBeChecked();
  await foto(page, '3-respondido');

  // Responder de novo não deixa lixo: trocar o sim/não grava só a troca.
  resposta = salvou(page, id);
  await page.getByRole('group', { name: PERGUNTA_PRECO }).getByRole('radio', { name: 'Sim' }).check({ force: true });
  await resposta;
  expect((await respostasNaApi(id))['passa-preco']).toBe(true);

});

test('limpar a resposta tira a chave; texto acima do limite fica na tela com aviso e não é salvo', async ({ page }) => {
  const id = await novoAgente(page);
  await escolherObjetivo(page, id, 'Qualificar contatos');
  const grupoPreco = page.getByRole('group', { name: PERGUNTA_PRECO });

  let resposta = salvou(page, id);
  await grupoPreco.getByRole('radio', { name: 'Sim' }).check({ force: true });
  await resposta;
  expect(await respostasNaApi(id)).toEqual({ 'passa-preco': true });
  resposta = salvou(page, id);
  await page.getByRole('button', { name: 'Limpar resposta' }).click();
  await resposta;
  expect(await respostasNaApi(id)).toEqual({});
  await expect(grupoPreco.getByRole('radio', { name: 'Sim' })).not.toBeChecked();
  await expect(grupoPreco.getByRole('radio', { name: 'Não' })).not.toBeChecked();

  // Limite de 20 caracteres na pergunta curta.
  const curta = page.getByRole('textbox', { name: new RegExp(PERGUNTA_CURTA) });
  resposta = salvou(page, id);
  await curta.fill('Orçamento');
  await resposta;
  await curta.fill('x'.repeat(21));
  await expect(page.getByText('Use no máximo 20 caracteres.')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await respostasNaApi(id)).toEqual({ palavra: 'Orçamento' });
  // Voltando para dentro do limite, salva de novo e o aviso some.
  resposta = salvou(page, id);
  await curta.fill('Prazo');
  await resposta;
  await expect(page.getByText('Use no máximo 20 caracteres.')).toHaveCount(0);
  expect(await respostasNaApi(id)).toEqual({ palavra: 'Prazo' });
});

test('trocar de objetivo: a resposta de uma pergunta com o mesmo identificador acompanha e as outras saem', async ({ page }) => {
  const id = await novoAgente(page);
  await escolherObjetivo(page, id, 'Qualificar contatos');
  let resposta = salvou(page, id);
  await page.getByRole('textbox', { name: new RegExp(PERGUNTA_TEXTO) }).fill('Quem pede orçamento.');
  await resposta;
  resposta = salvou(page, id);
  await page.getByRole('group', { name: PERGUNTA_PRECO }).getByRole('radio', { name: 'Sim' }).check({ force: true });
  await resposta;
  expect(await respostasNaApi(id)).toEqual({ foco: 'Quem pede orçamento.', 'passa-preco': true });

  await escolherObjetivo(page, id, 'Vender');
  await expect(page.getByRole('textbox', { name: /Qual é o foco da venda\?/ })).toHaveValue('Quem pede orçamento.');
  await expect(page.getByRole('group', { name: PERGUNTA_PRECO })).toHaveCount(0);
  await expect.poll(() => respostasNaApi(id)).toEqual({ foco: 'Quem pede orçamento.' });

  // Objetivo sem perguntas: some a seção e as respostas saem.
  await escolherObjetivo(page, id, 'Só conversar');
  await expect(page.getByRole('heading', { name: 'Perguntas sobre o objetivo' })).toHaveCount(0);
  await expect.poll(() => respostasNaApi(id)).toEqual({});
  await foto(page, '4-sem-perguntas');
});

test('Upp: a aba Catálogo do perfil edita as perguntas do objetivo (texto, tipo, limite, opções e orientações do sim e do não)', async ({ browser }) => {
  // Contexto novo: o beforeEach já entrou como empresa cliente e a sessão da Upp não pode conviver com ela.
  const contexto = await browser.newContext({ locale: 'pt-BR' });
  const page = await contexto.newPage();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
  await expect(page).toHaveURL(/\/upp\/empresas$/);
  await page.goto(`/upp/perfis/${perfilId}`);
  await aguardarCasca(page);
  await page.getByRole('tablist').getByRole('tab', { name: /^Catálogo/ }).click();
  // Primeiro objetivo ("Qualificar contatos"): as quatro perguntas semeadas aparecem como cartões.
  await expect(page.getByText('Perguntas', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Pergunta/ }).first()).toHaveValue(PERGUNTA_TEXTO);

  // A nova pergunta entra no fim do primeiro objetivo (o segundo tem mais uma, que vem depois na tela).
  const antes = OBJETIVOS[0]!.perguntas.length;
  const totalAntes = await page.getByRole('button', { name: /^Remover pergunta/ }).count();
  await page.getByRole('button', { name: 'Adicionar pergunta' }).first().click();
  await expect(page.getByRole('button', { name: /^Remover pergunta/ })).toHaveCount(totalAntes + 1);
  const novas = page.getByRole('textbox', { name: /^Pergunta/ });
  await novas.nth(antes).fill('O agente pode dar desconto?');
  // Tipo "Sim ou não": aparecem as duas orientações; o identificador é sugerido a partir do texto.
  await page.getByRole('combobox', { name: /Tipo de resposta/ }).nth(antes).click();
  await page.getByRole('option', { name: 'Sim ou não' }).click();
  await page.getByRole('textbox', { name: /Se a resposta for Sim/ }).last().fill('Pode oferecer até o desconto da tabela.');
  await page.getByRole('textbox', { name: /Se a resposta for Não/ }).last().fill('Não ofereça desconto.');
  await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'quem-e-o-agente', '5-upp-catalogo.png'), fullPage: true });
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(page.getByRole('button', { name: 'Salvar perfil' })).toBeDisabled({ timeout: 20_000 });

  const salvo = (await upp.get(`/profiles/${perfilId}`)).corpo.objetivos[0].perguntas as Array<Record<string, unknown>>;
  expect(salvo).toHaveLength(antes + 1);
  expect(salvo[antes]).toMatchObject({ texto: 'O agente pode dar desconto?', tipo: 'sim_nao', instrucaoSim: 'Pode oferecer até o desconto da tabela.', instrucaoNao: 'Não ofereça desconto.' });
  expect(String(salvo[antes]!.id)).toMatch(/^[a-z0-9-]+$/);
  await contexto.close();
});
