// Revisão obrigatória ao publicar e ao restaurar: tela desatualizada (outra aba, outra pessoa) não publica nem substitui o rascunho.
// "Outra aba" é a API mexendo no rascunho depois que a tela abriu. Textos da tela de versões: PROPOSTA (aguardam aprovação do João).
import { arquivarAgente, aguardarCasca, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

let api: ClienteApi;
let id: string;

const detalhe = async () => (await api.get(`/agents/${id}`)).corpo;
async function salvarNaOutraAba(saudacao: string) {
  const r = await api.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': saudacao }, revisaoBase: (await detalhe()).revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}
async function publicarPelaApi(nota: string) {
  const r = await api.post(`/agents/${id}/publish`, { nota, revisaoBase: (await detalhe()).revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}

test.beforeEach(async ({ context }) => {
  api = await clienteApi('alfa');
  await garantirEmpresaPublicada(api); // publicar o agente exige a empresa publicada (EMP-5)
  id = (await criarAgenteRascunho(api, `E2E revisao ${sufixo()}`)).id;
  await entrarComo(context, 'alfa');
});
test.afterEach(async () => arquivarAgente(api, id));

test('versões: tela aberta antes da mudança recebe o aviso, não perde as marcações e restaura depois de atualizar', async ({ page }) => {
  await publicarPelaApi('Primeira');
  await salvarNaOutraAba('Olá! Segunda versão.');
  await publicarPelaApi('Segunda');

  await page.goto(`/agentes/${id}/versoes`);
  await aguardarCasca(page);
  await page.getByRole('checkbox', { name: 'Marcar a versão 1 para comparar' }).check({ force: true });
  await page.getByRole('checkbox', { name: 'Marcar a versão 2 para comparar' }).check({ force: true });

  await salvarNaOutraAba('Olá! Trabalho da outra aba.');
  const antes = await detalhe();

  await page.getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  const aviso = page.getByRole('alert').filter({ hasText: 'O rascunho mudou' });
  await expect(aviso).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await detalhe()).toEqual(antes);
  await expect(page.getByRole('button', { name: 'Comparar as 2 versões marcadas' })).toBeVisible();

  await aviso.getByRole('button', { name: 'Atualizar a tela' }).click();
  await expect(aviso).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Comparar as 2 versões marcadas' })).toBeVisible();

  // Tela em dia: agora ela sabe do trabalho não publicado e pede para substituir.
  await page.getByRole('listitem').filter({ hasText: 'Primeira' }).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar para o rascunho' }).click();
  await page.getByRole('dialog', { name: 'Substituir o rascunho atual?' }).getByRole('button', { name: 'Substituir o rascunho' }).click();
  await page.waitForURL(`**/agentes/${id}`);
  const depois = await detalhe();
  expect(depois.revisaoRascunho).toBe(antes.revisaoRascunho + 1);
  expect(depois.config.identidade.saudacao).not.toBe('Olá! Trabalho da outra aba.');
  expect(depois.versaoPublicada.numero).toBe(2);
});

test('publicar: editor aberto antes da mudança da outra aba não publica e mostra o motivo; a nota continua escrita', async ({ page }) => {
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
  await expect(publicar).toBeEnabled();
  await publicar.click();
  const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
  const nota = modal.getByRole('textbox', { name: /Nota da publicação/ });
  await expect(async () => {
    await nota.fill('Nota que não pode sumir');
    await expect(nota).toHaveValue('Nota que não pode sumir', { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await salvarNaOutraAba('Olá! Trabalho da outra aba.');
  await modal.getByRole('button', { name: /^Publicar/ }).click();
  await expect(modal.getByRole('alert').filter({ hasText: 'Atualize a tela para ver a versão mais recente antes de publicar.' })).toBeVisible();
  await expect(nota).toHaveValue('Nota que não pode sumir');
  expect((await detalhe()).versaoPublicada).toBeNull();
});
