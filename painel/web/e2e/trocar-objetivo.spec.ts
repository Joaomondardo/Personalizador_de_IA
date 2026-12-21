// Trocar de objetivo: a tela mostra só as respostas que o servidor guardou. Uma resposta de um objetivo anterior não reaparece marcada
// ao voltar a uma pergunta repetida (antes, a tela mostrava "Sim" e o servidor não tinha a resposta; a pendência ficava sem erro no campo).
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
});
test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
});
test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

test('A → B → C: a resposta de A não reaparece marcada em C quando B não tem a pergunta', async ({ page }) => {
  // Gestor de Relatórios: "Mostrar os números de cada atendente?" existe nos objetivos de atendimento e completo, não no de agentes.
  const perfil = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Gestor de Relatórios');
  const r = await api.post('/agents', { perfilId: perfil.id, nome: `E2E trocar objetivo ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  const id = r.corpo.id as string;
  criados.push(id);
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Próxima etapa' }).click();
  const salvou = () => page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());
  const objetivo = (nome: RegExp) => page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio', { name: nome });
  const pergunta = page.getByRole('group', { name: 'Mostrar os números de cada atendente?' });
  const respostas = async () => (await api.get(`/agents/${id}`)).corpo.config.objetivo.respostas as Record<string, unknown>;

  let s = salvou();
  await expect(async () => objetivo(/Relatório do atendimento/).check({ force: true, timeout: 2_000 })).toPass();
  await s;
  s = salvou();
  await pergunta.getByRole('radio', { name: 'Sim' }).check({ force: true });
  await s;
  expect(await respostas()).toMatchObject({ 'por-atendente': true });

  s = salvou();
  await objetivo(/Relatório dos agentes/).check({ force: true });
  await s;
  await expect(pergunta).toHaveCount(0);
  expect(await respostas()).not.toHaveProperty('por-atendente');

  s = salvou();
  await objetivo(/Os dois relatórios/).check({ force: true });
  await s;
  await expect(pergunta).toHaveCount(1);
  // A tela e o servidor dizem a mesma coisa: nada marcado e nada guardado.
  await expect(pergunta.getByRole('radio', { name: 'Sim' })).not.toBeChecked();
  await expect(pergunta.getByRole('radio', { name: 'Não' })).not.toBeChecked();
  expect(await respostas()).not.toHaveProperty('por-atendente');
});
