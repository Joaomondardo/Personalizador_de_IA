// O horário da equipe em texto (dia e faixas) no histórico e no resumo da publicação: sem tratamento próprio, cada faixa saía "[object Object]".
import { expect, test } from '@playwright/test';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, limparSobrasE2E, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let id: string | undefined;

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
  await garantirEmpresaPublicada(api);
});
test.afterAll(() => arquivarAgente(api, id));

const publicar = async (nota: string) => {
  const p = await api.post(`/agents/${id}/publish`, { nota, revisaoBase: (await api.get(`/agents/${id}`)).corpo.revisaoRascunho });
  expect(p.status, JSON.stringify(p.corpo)).toBe(200);
};

test('Ver, Comparar e a janela de publicar mostram os dias e as faixas', async ({ context, page }) => {
  id = (await criarAgenteRascunho(api, `E2E Horário histórico ${sufixo()}`)).id; // segunda a sexta
  await publicar('Versão 1');
  const faixas = [
    { dia: 6, inicio: '08:00', fim: '12:00' },
    { dia: 1, inicio: '13:00', fim: '18:00' },
    { dia: 1, inicio: '08:00', fim: '12:00' },
  ];
  const r = await api.patch(`/agents/${id}/draft`, { patch: { 'horarios.faixas': faixas }, revisaoBase: (await api.get(`/agents/${id}`)).corpo.revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  // O que cada tela diz (resumo por etapa da API, DEV-366): na versão, o dia inteiro; na comparação, só os dias que mudaram.
  const resumo = ['Segunda: 08:00 às 12:00 e 13:00 às 18:00', 'Sábado: 08:00 às 12:00'];
  const mudancas = ['Segunda: 08:00 às 18:00 → 08:00 às 12:00 e 13:00 às 18:00', 'Terça: 08:00 às 18:00 → Sem atendimento', 'Sábado: 08:00 às 12:00'];

  await entrarComo(context, 'alfa');
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  const janela = page.getByRole('dialog', { name: 'Publicar o agente' });
  for (const t of mudancas) await expect(janela).toContainText(t);
  await expect(janela).not.toContainText('[object');

  await publicar('Versão 2');
  await page.goto(`/agentes/${id}/versoes`);
  await page.getByRole('button', { name: /^Ver/ }).first().click();
  const gaveta = page.getByRole('dialog').first();
  for (const t of resumo) await expect(gaveta).toContainText(t);
  await expect(gaveta).not.toContainText('[object');
  await page.keyboard.press('Escape');

  const marcar = page.getByRole('checkbox');
  await marcar.nth(0).check({ force: true });
  await marcar.nth(1).check({ force: true });
  await page.getByRole('button', { name: /Comparar/ }).click();
  const comparar = page.getByRole('dialog', { name: /comparada com a versão/ });
  for (const t of mudancas) await expect(comparar).toContainText(t);
  await expect(comparar).not.toContainText('[object');
});
