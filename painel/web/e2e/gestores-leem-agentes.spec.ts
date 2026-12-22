// As duas leituras dos Gestores (GA-1) no editor, sempre travadas e com o aviso da tela Testar. "Ler os números do atendimento": já ligada no Gestor
// de Atendimento; no de Relatórios, quem liga as duas é o objetivo. Cria agentes e arquiva no fim. Sem IA.
import { expect, test } from './fixtures';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, entrarComo, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const LER = 'ler_atividade_agentes';
const NUMEROS = 'ler_numeros_atendimento';
const AVISO = 'No teste você vê os números. No WhatsApp, só os telefones de “Quem pode conversar com o Gestor?” recebem.';
let api: ClienteApi;
const criados: string[] = [];

async function criar(perfil: string): Promise<{ id: string; revisao: number }> {
  const modelo = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === perfil);
  expect(modelo, `${perfil} no catálogo da conta`).toBeTruthy();
  const r = await api.post('/agents', { perfilId: modelo.id, nome: `E2E ${perfil} ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  return { id: r.corpo.id, revisao: r.corpo.revisaoRascunho };
}
const ativas = async (id: string): Promise<string[]> => (await api.get(`/agents/${id}`)).corpo.config.habilidades.ativas;

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  test.skip(!(await acessoLiberado(api)), 'A conta Demo Alfa está sem acesso liberado neste banco.');
});
test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
});

test('Gestor de Atendimento: já vem com os números do atendimento, travados, sem a leitura dos agentes, e a tela Testar mostra o aviso', async ({ page, context }) => {
  const { id, revisao } = await criar('Gestor de Atendimento');
  expect(await ativas(id)).toEqual(['consultar_base', NUMEROS]);
  for (const lista of [['consultar_base', NUMEROS, LER], ['consultar_base']]) {
    const r = await api.patch(`/agents/${id}/draft`, { patch: { 'habilidades.ativas': lista }, revisaoBase: revisao });
    expect(r.status, JSON.stringify(r.corpo)).toBeGreaterThanOrEqual(400);
  }
  expect(await ativas(id)).toEqual(['consultar_base', NUMEROS]);

  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  const chat = page.getByRole('region', { name: 'Chat de teste' });
  await expect(chat).toBeVisible();
  await expect(chat.getByText(AVISO)).toBeVisible();
});

test('Gestor de Relatórios: o objetivo liga e desliga cada leitura, e o aviso acompanha', async ({ page, context }) => {
  const { id, revisao } = await criar('Gestor de Relatórios');
  expect(await ativas(id)).toEqual(['consultar_base']);
  const escolher = async (objetivo: string, revisaoBase: number): Promise<number> => {
    const r = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.id': objetivo }, revisaoBase });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    return r.corpo.revisao;
  };
  // Antes de escolher o objetivo nenhuma leitura está ligada: sem aviso.
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
  const chat = page.getByRole('region', { name: 'Chat de teste' });
  const abrir = async () => {
    await page.goto(`/agentes/${id}`);
    await aguardarCasca(page);
    await expect(chat).toBeVisible();
  };
  await abrir();
  await expect(chat.getByText(AVISO)).toHaveCount(0);

  let rev = await escolher('relatorio-agentes', revisao);
  expect(await ativas(id)).toEqual(['consultar_base', LER]);
  // Travada: o cliente vê e não desliga.
  const semEla = await api.patch(`/agents/${id}/draft`, { patch: { 'habilidades.ativas': ['consultar_base'] }, revisaoBase: rev });
  expect(semEla.status, JSON.stringify(semEla.corpo)).toBeGreaterThanOrEqual(400);
  expect(await ativas(id)).toContain(LER);
  rev = await escolher('relatorio-atendimento', rev);
  expect(await ativas(id)).toEqual(['consultar_base', NUMEROS]);
  await abrir();
  await expect(chat.getByText(AVISO)).toBeVisible();
  await escolher('relatorio-completo', rev);
  expect((await ativas(id)).sort()).toEqual(['consultar_base', LER, NUMEROS].sort());
  await abrir();
  await expect(chat.getByText(AVISO)).toBeVisible();
  mkdirSync(PASTA_EVIDENCIAS, { recursive: true });
  await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'gestor-testar-aviso.png') });
});
