// Horário da equipe por agente (PASSO 2 de 21/12): etapa nova no editor, faixas juntadas ao salvar com aviso, publicação bloqueada sem horário e
// situação da equipe (dentro ou fora) no chat de teste, pelo horário simulado. Sem IA paga: o modo de demonstração responde.
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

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

const faixasDo = async (id: string) => ((await api.get(`/agents/${id}`)).corpo.config.horarios?.faixas ?? []) as Array<{ dia: number; inicio: string; fim: string }>;

test('a etapa "Horário da equipe" cadastra faixas e orientação; sem horário a publicação fica bloqueada', async ({ page }) => {
  const a = await criarAgenteRascunho(api, `E2E Horário ${sufixo()}`, { semHorario: true });
  criados.push(a.id);
  // Sem horário: a validação bloqueia só a publicação, na etapa do horário.
  const v = (await api.get(`/agents/${a.id}/validation`)).corpo;
  expect(v.podePublicar).toBe(false);
  expect(v.podeTestar).toBe(true);

  await page.goto(`/agentes/${a.id}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Horário da equipe');
  await expect(page.getByText('Este horário não é o da empresa')).toBeVisible();
  await expect(page.getByText('Nenhum horário cadastrado. Sem ele, o agente não pode ser publicado.')).toBeVisible();

  // Sugestão de segunda a sexta, 08:00 às 18:00: grava e a tela mostra a segunda com a faixa.
  await page.getByRole('button', { name: 'Usar segunda a sexta, das 08:00 às 18:00' }).click();
  await expect.poll(async () => (await faixasDo(a.id)).length, { timeout: 15_000 }).toBe(5);
  await expect(page.getByRole('button', { name: 'Segunda-feira, faixa 1, início: 08:00' })).toBeVisible();

  // Mais uma faixa na segunda (o começo cai dentro do fim da primeira não acontece: a sugestão vem uma hora depois): grava 6 faixas.
  await page.getByRole('button', { name: 'Adicionar faixa: Segunda-feira' }).click();
  await expect.poll(async () => (await faixasDo(a.id)).length, { timeout: 15_000 }).toBe(6);

  // Sem pendência de horário depois de cadastrar.
  await expect.poll(async () => (await api.get(`/agents/${a.id}/validation`)).corpo.etapas.find((e: { id: string }) => e.id === 'horarios')?.pendencias.length ?? 0, { timeout: 15_000 }).toBe(0);

  // Orientação para fora do horário: limite de 300 caracteres mostrado na tela.
  const caixa = page.getByLabel('Orientação para fora do horário');
  await caixa.fill('Voltamos amanhã às 8h.');
  await expect.poll(async () => (await api.get(`/agents/${a.id}`)).corpo.config.horarios?.mensagemFora, { timeout: 15_000 }).toBe('Voltamos amanhã às 8h.');
});

test('faixas que se encostam, enviadas pela API, voltam juntas e o servidor devolve o dia juntado', async () => {
  const a = await criarAgenteRascunho(api, `E2E Horário juntar ${sufixo()}`);
  criados.push(a.id);
  const det = (await api.get(`/agents/${a.id}`)).corpo;
  const r = await api.patch(`/agents/${a.id}/draft`, {
    patch: {
      'horarios.faixas': [
        { dia: 3, inicio: '08:00', fim: '12:00' },
        { dia: 3, inicio: '12:00', fim: '18:00' },
      ],
    },
    revisaoBase: det.revisaoRascunho,
  });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  expect(r.corpo.diasComFaixasJuntadas).toEqual([3]);
  expect(await faixasDo(a.id)).toEqual([{ dia: 3, inicio: '08:00', fim: '18:00' }]);
});

test('o chat de teste mostra se a equipe está dentro ou fora do horário, pelo horário simulado', async ({ page }) => {
  const a = await criarAgenteRascunho(api, `E2E Horário teste ${sufixo()}`);
  criados.push(a.id);
  const det = (await api.get(`/agents/${a.id}`)).corpo;
  const faixas = [1, 2, 3, 4, 5].flatMap((dia) => [
    { dia, inicio: '08:00', fim: '12:00' },
    { dia, inicio: '13:00', fim: '18:00' },
  ]);
  const g = await api.patch(`/agents/${a.id}/draft`, { patch: { 'horarios.faixas': faixas }, revisaoBase: det.revisaoRascunho });
  expect(g.status, JSON.stringify(g.corpo)).toBe(200);

  await page.goto(`/agentes/${a.id}`);
  await aguardarCasca(page);
  await page.getByRole('button', { name: /Simular situação/ }).click();
  const situacao = page.getByTestId('situacao-equipe');
  const horario = page.getByLabel('Testar como se fosse (horário de Brasília)');

  // Segunda-feira, 21/12/2026: 12:30 é o intervalo do almoço (fora); 14:00 é dentro; 19:00 é fora; domingo 10:00 é fora.
  await horario.fill('2026-12-21T12:30');
  await expect(situacao).toContainText('fora do horário');
  await horario.fill('2026-12-21T14:00');
  await expect(situacao).toContainText('dentro do horário');
  await horario.fill('2026-12-21T19:00');
  await expect(situacao).toContainText('fora do horário');
  await horario.fill('2026-12-20T10:00');
  await expect(situacao).toContainText('fora do horário');
});
