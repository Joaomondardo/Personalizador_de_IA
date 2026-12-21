// QA de 21/12 (sem IA): achados 9, 15 e 17.
// - 17: na tela "Habilidades", o interruptor leva só o nome da habilidade (antes era "Ligar X", mesmo com ela ligada).
// - 15: "Sobre a empresa" diz por que "Publicar" está desativado e pede confirmação antes de sair com alterações não salvas.
// - 9: a "Mensagem quando há um problema" em branco volta ao texto padrão do modelo (sem ela, a pessoa ficaria sem resposta).
// O teste da empresa cria uma empresa nova pela Upp; o da mensagem cria um agente e arquiva no fim.
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, entrarComoEmpresa, sufixo } from './ajudantes';

test('achado 17: os interruptores de "Habilidades" levam só o nome da habilidade', async ({ page, context }) => {
  await entrarComo(context, 'alfa');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/habilidades');
  await aguardarCasca(page);
  const interruptores = page.getByRole('switch');
  await expect(interruptores.first()).toBeVisible();
  expect(await interruptores.count()).toBeGreaterThan(0);
  await expect(page.getByRole('switch', { name: /^(Ligar|Desligar)\b/ })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Criar card no CRM', exact: true })).toHaveCount(1);
});

test('achado 15: "Sobre a empresa" explica o "Publicar" desativado e avisa antes de sair sem salvar', async ({ page, context }) => {
  const empresa = { id: randomUUID(), nome: `E2E QA 21-12 ${sufixo()}` };
  const upp = await clienteApi('upp');
  const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
  expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
  const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
  expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);

  await entrarComoEmpresa(context, empresa.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/empresa');
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');

  // "Publicar" desativado sempre vem com o motivo escrito; ativo, sem motivo.
  const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
  const motivo = page.locator('#empresa-publicar-motivo');
  await expect(publicar).toBeVisible();
  if (await publicar.isDisabled()) await expect(motivo).toHaveText(/para publicar/);
  else await expect(motivo).toHaveCount(0);

  // Com alteração não salva, o motivo some (há o que publicar) e o clique no menu pede confirmação.
  const razao = page.getByRole('textbox', { name: /^Razão social/ });
  await razao.fill(`Empresa do teste ${sufixo()} Ltda`);
  await expect(motivo).toHaveCount(0);
  await expect(publicar).toBeEnabled();

  const menuAgentes = page.locator('a[href="/agentes"]:visible').first();
  await menuAgentes.click();
  const aviso = page.getByRole('dialog').filter({ hasText: 'Sair sem salvar?' });
  await expect(aviso).toBeVisible();
  await aviso.getByRole('button', { name: 'Cancelar' }).click();
  await expect(aviso).toHaveCount(0);
  await expect(page).toHaveURL(/\/empresa$/);
  await expect(razao).toHaveValue(/^Empresa do teste /);

  await menuAgentes.click();
  await aviso.getByRole('button', { name: 'Sair sem salvar' }).click();
  await expect(page).toHaveURL(/\/agentes$/);
});

test('achado 9: mensagem de problema em branco volta ao texto padrão do modelo', async () => {
  const api = await clienteApi('alfa');
  const agente = await criarAgenteRascunho(api, `E2E QA 21-12 ${sufixo()}`);
  try {
    const padrao = (await api.get(`/agents/${agente.id}`)).corpo.config.problemas.mensagem as string;
    expect(padrao.trim()).not.toBe('');

    const outra = await api.patch(`/agents/${agente.id}/draft`, { patch: { 'problemas.mensagem': 'Tive um problema aqui. Já volto.' }, revisaoBase: agente.revisaoRascunho });
    expect(outra.status, JSON.stringify(outra.corpo)).toBe(200);
    expect(outra.corpo.config.problemas.mensagem).toBe('Tive um problema aqui. Já volto.');

    const vazia = await api.patch(`/agents/${agente.id}/draft`, { patch: { 'problemas.mensagem': '   ' }, revisaoBase: outra.corpo.revisao ?? agente.revisaoRascunho + 1 });
    expect(vazia.status, JSON.stringify(vazia.corpo)).toBe(200);
    expect(vazia.corpo.config.problemas.mensagem).toBe(padrao.trim());
  } finally {
    await arquivarAgente(api, agente.id);
  }
});
