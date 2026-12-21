// Gestor de Relatórios só com "Agentes de IA": publica sem o horário da equipe e o passo é pulado no editor (João, 21/12, 19h43;
// esteira-por-agente.md, 3.8, passo 7). Com outro objetivo, o passo volta e continua obrigatório. Sem IA.
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, garantirEmpresaPublicada, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let id: string;

const patch = async (campos: Record<string, unknown>) => {
  const r = await api.patch(`/agents/${id}/draft`, { patch: campos, revisaoBase: (await api.get(`/agents/${id}`)).corpo.revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
};
const codigos = async () => ((await api.get(`/agents/${id}/validation`)).corpo.etapas as Array<{ pendencias: Array<{ codigo: string }> }>).flatMap((e) => e.pendencias.map((p) => p.codigo));

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await garantirEmpresaPublicada(api);
});
test.beforeEach(async ({ context, page }) => {
  const modelo = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Gestor de Relatórios');
  expect(modelo, 'Gestor de Relatórios no catálogo da conta').toBeTruthy();
  const r = await api.post('/agents', { perfilId: modelo.id, nome: `E2E Gestor sem horário ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  id = r.corpo.id;
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
});
test.afterEach(async () => arquivarAgente(api, id));

test('só "Agentes de IA": o passo do horário é pulado, Habilidades abre e a publicação não pede horário', async ({ page }) => {
  await patch({ 'objetivo.id': 'relatorio-agentes' });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await expect(page.locator('#titulo-etapa')).toBeVisible();
  await expect(page.getByRole('button', { name: /Horário/ })).toHaveCount(0);
  // Anda pela esteira de criação, etapa por etapa: chega a Habilidades sem passar pelo horário.
  await irParaEtapa(page, 'Habilidades');
  await expect(page.getByText('Horário da equipe', { exact: true })).toHaveCount(0);
  const depois = await codigos();
  expect(depois).not.toContain('HORARIO_NAO_DEFINIDO');
});

test('trocar o objetivo na tela traz o passo de volta, obrigatório; o horário preenchido não é apagado', async ({ page }) => {
  await patch({ 'objetivo.id': 'relatorio-agentes' });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  const passo = page.getByRole('button', { name: /Horário/ });
  await expect(page.locator('#titulo-etapa')).toBeVisible();
  await expect(passo).toHaveCount(0);

  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  await page.getByRole('radio', { name: /Os dois relatórios/ }).check({ force: true });
  await expect(passo).toHaveCount(1);
  await expect.poll(codigos, { timeout: 15_000 }).toContain('HORARIO_NAO_DEFINIDO');

  // Com horário preenchido, voltar para "Agentes de IA" não apaga nada, e o passo continua à vista para a pessoa poder mudar.
  const faixas = [{ dia: 1, inicio: '08:00', fim: '18:00' }];
  await patch({ 'horarios.faixas': faixas });
  await patch({ 'objetivo.id': 'relatorio-agentes' });
  await page.reload();
  await aguardarCasca(page);
  await expect(passo).toHaveCount(1);
  expect((await api.get(`/agents/${id}`)).corpo.config.horarios.faixas).toEqual(faixas);
});
