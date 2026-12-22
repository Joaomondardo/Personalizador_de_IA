// QA de 21/12 (sem IA), no editor do agente: achados 2, 4, 8 e 12.
// - 2: o Financeiro tem um objetivo só, já escolhido na criação; o passo 2 mostra direto as perguntas.
// - 4: na etapa "Habilidades", as habilidades de consulta aparecem com o nome da tela "Habilidades", mesmo quando o modelo do agente
//   não está mais no catálogo da conta (era o caso em que apareciam consultar_base, consultar_contato e interpretar_datas).
// - 8: o painel "Consumo e webhook" (só na Área da Upp desde a E7.3) diz de quem é a chave de IA (da Upp ou da empresa), conforme o provedor do agente.
// - 12: a descrição da etapa "Modelo de IA" não cita o que a conta cliente não vê nela.
// Os provedores e o catálogo da conta são trocados só na resposta que chega ao navegador (page.route): nada muda no banco.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, criarAgenteRascunho, entrarComo, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
});
test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
});
test.beforeEach(async ({ context, page }) => {
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
});

async function abrirEditor(page: Page, id: string) {
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await expect(page.locator('#titulo-etapa')).toBeVisible();
}

test('achado 2: o Financeiro nasce com o objetivo único já escolhido e o passo 2 mostra direto as perguntas', async ({ page }) => {
  const perfis = (await api.get('/profiles')).corpo.itens as Array<{ id: string; nome: string; objetivos?: Array<{ id: string; perguntas: Array<{ texto: string }> }> }>;
  const financeiro = perfis.find((p) => p.nome === 'Financeiro');
  expect(financeiro, 'o Financeiro está no catálogo da conta').toBeTruthy();
  expect(financeiro!.objetivos?.map((o) => o.id)).toEqual(['segunda-via']);

  const r = await api.post('/agents', { perfilId: financeiro!.id, nome: `E2E QA Financeiro ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id as string);
  expect((await api.get(`/agents/${r.corpo.id}`)).corpo.config.objetivo.id).toBe('segunda-via');

  await abrirEditor(page, r.corpo.id as string);
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  // Passo 2: a primeira pergunta do objetivo já está na tela, sem a pessoa escolher nada.
  await expect(page.getByText(financeiro!.objetivos![0]!.perguntas[0]!.texto).first()).toBeVisible();
  // Com um objetivo só e já marcado, não há o que escolher: o cartão do objetivo não aparece.
  await expect(page.getByRole('group', { name: /Escolha o que este agente/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Objetivo do agente' })).toHaveCount(0);
});

test('achado 4: a etapa "Habilidades" usa os nomes da tela "Habilidades", mesmo com o modelo fora do catálogo da conta', async ({ page }) => {
  const a = await criarAgenteRascunho(api, `E2E QA nomes ${sufixo()}`);
  criados.push(a.id);
  const perfilId = (await api.get(`/agents/${a.id}`)).corpo.perfil.id as string;
  // O catálogo que chega ao navegador vem sem o modelo deste agente (como quando a Upp o tira do catálogo).
  await page.route(/\/profiles(\?.*)?$/, async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    if (Array.isArray(corpo?.itens)) corpo.itens = corpo.itens.filter((p: { id: string }) => p.id !== perfilId);
    await rota.fulfill({ response: resposta, json: corpo });
  });
  await abrirEditor(page, a.id);
  await irParaEtapa(page, 'Habilidades');
  const etapa = page.getByRole('main');
  await expect(etapa.getByText(/\b(consultar_base|consultar_contato|interpretar_datas)\b/)).toHaveCount(0);
  const daEmpresa = (await api.get('/tenant/skills')).corpo.itens as Array<{ chave: string; nome: string }>;
  const consulta = daEmpresa.find((h) => h.chave === 'consultar_base');
  expect(consulta?.nome, 'a tela Habilidades tem nome para consultar_base').toBeTruthy();
  await expect(etapa.getByText(consulta!.nome, { exact: true }).first()).toBeVisible();
});

for (const caso of [
  { origem: 'UPP', texto: 'O custo vai para a chave de IA da Upp, que a empresa do cliente usa.', fora: 'O custo vai para a chave de IA da empresa do cliente.' },
  { origem: 'EMPRESA', texto: 'O custo vai para a chave de IA da empresa do cliente.', fora: 'O custo vai para a chave de IA da Upp' },
] as const) {
  test(`achado 8: "Consumo e webhook" diz que a chave é da ${caso.origem === 'UPP' ? 'Upp' : 'empresa'} quando o provedor é da ${caso.origem === 'UPP' ? 'Upp' : 'empresa'}`, async ({ page, context }) => {
    const a = await criarAgenteRascunho(api, `E2E QA chave ${sufixo()}`);
    criados.push(a.id);
    // O provedor de demonstração não tem chave (a frase some). Aqui a resposta chega como um provedor de verdade, com a origem do caso.
    await page.route(/\/providers\/disponiveis(\?.*)?$/, async (rota) => {
      const resposta = await rota.fetch();
      const corpo = await resposta.json();
      for (const p of corpo?.itens ?? []) Object.assign(p, { tipo: 'openai', origem: caso.origem });
      await rota.fulfill({ response: resposta, json: corpo });
    });
    await context.clearCookies();
    await entrarComo(context, 'upp');
    await page.goto(`/upp/empresas/${COMPANY.alfa}/agentes/${a.id}`);
    await aguardarCasca(page);
    const bloco = page.locator('details.u-editor__resumo').first();
    // Só o resumo do próprio bloco: com consumo, há um segundo <summary> dentro dele ("Ver de onde vem esse total") e o modo estrito falhava.
    await bloco.locator(':scope > summary').click();
    await expect(bloco.getByText(caso.texto)).toBeVisible();
    await expect(bloco.getByText(caso.fora)).toHaveCount(0);
  });
}

test('achado 12: a descrição da etapa "Modelo de IA" não cita divisão em mensagens, ritmo de envio nem limites', async ({ page }) => {
  const a = await criarAgenteRascunho(api, `E2E QA descricao ${sufixo()}`);
  criados.push(a.id);
  await abrirEditor(page, a.id);
  await irParaEtapa(page, 'Modelo de IA');
  const descricao = page.locator('.u-card__desc').first();
  await expect(descricao).toHaveText('Quem gera as respostas do agente e o que ele diz quando não consegue responder.');
  await expect(descricao).not.toHaveText(/dividida|ritmo de envio|limites/);
});
