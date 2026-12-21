// "Ler o que os agentes de IA fizeram" (GA-1) no editor: só no Gestor de Relatórios, travada, ligada pelo objetivo e com o aviso da tela
// Testar. O Gestor de Atendimento não a tem (João, 21/12). Cria agentes e arquiva no fim. Sem IA.
import { expect, test } from './fixtures';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, entrarComo, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const LER = 'ler_atividade_agentes';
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

test('Gestor de Atendimento: não tem a habilidade, o cliente não consegue ligá-la e a tela Testar não mostra o aviso', async ({ page, context }) => {
  const { id, revisao } = await criar('Gestor de Atendimento');
  expect(await ativas(id)).not.toContain(LER);
  const comEla = await api.patch(`/agents/${id}/draft`, { patch: { 'habilidades.ativas': ['consultar_base', LER] }, revisaoBase: revisao });
  expect(comEla.status, JSON.stringify(comEla.corpo)).toBeGreaterThanOrEqual(400);
  expect(await ativas(id)).not.toContain(LER);

  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  const chat = page.getByRole('region', { name: 'Chat de teste' });
  await expect(chat).toBeVisible();
  await expect(chat.getByText(AVISO)).toHaveCount(0);
});

test('Gestor de Relatórios: o objetivo liga e desliga a habilidade, e o aviso acompanha', async ({ page, context }) => {
  const { id, revisao } = await criar('Gestor de Relatórios');
  expect(await ativas(id)).not.toContain(LER);
  const escolher = async (objetivo: string, revisaoBase: number): Promise<number> => {
    const r = await api.patch(`/agents/${id}/draft`, { patch: { 'objetivo.id': objetivo }, revisaoBase });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    return r.corpo.revisao;
  };
  let rev = await escolher('relatorio-agentes', revisao);
  expect(await ativas(id)).toContain(LER);
  // Travada: o cliente vê e não desliga.
  const semEla = await api.patch(`/agents/${id}/draft`, { patch: { 'habilidades.ativas': ['consultar_base'] }, revisaoBase: rev });
  expect(semEla.status, JSON.stringify(semEla.corpo)).toBeGreaterThanOrEqual(400);
  expect(await ativas(id)).toContain(LER);
  rev = await escolher('relatorio-atendimento', rev);
  expect(await ativas(id)).not.toContain(LER);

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
  await escolher('relatorio-completo', rev);
  expect(await ativas(id)).toContain(LER);
  await abrir();
  await expect(chat.getByText(AVISO)).toBeVisible();
  mkdirSync(PASTA_EVIDENCIAS, { recursive: true });
  await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'gestor-testar-aviso.png') });
});
