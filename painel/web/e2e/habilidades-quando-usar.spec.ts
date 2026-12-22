// Habilidade ligada configura o comportamento do agente (E4.8 e E4.9; João, 22/12): o "quando usar" do catálogo na etapa Habilidades, os avisos de
// transferir, "Criar card" antes das outras do card, "Temas a evitar" fora dos Gestores, e os campos e avisos da Área da Upp. Sem IA.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, entrarComo, irParaEtapa, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

const SEM_TEXTO = 'Quando o agente usa: Quando as suas regras pedirem.';
let api: ClienteApi;
let upp: ClienteApi;
const criados: string[] = [];
const perfisCriados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  test.skip(!(await acessoLiberado(api)), 'A conta Demo Alfa está sem acesso liberado neste banco.');
});
test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
  // Perfil não se apaga: o do teste fica inativo e fora do catálogo.
  for (const id of perfisCriados.splice(0)) {
    const { id: _i, tenantIds: _t, todasEmpresas: _e, criadoEm: _c, atualizadoEm: _a, ...def } = (await upp.get(`/profiles/${id}`)).corpo;
    await upp.put(`/profiles/${id}`, { ...def, ativo: false, situacaoCatalogo: 'RASCUNHO' });
  }
});

async function criar(perfil: string): Promise<string> {
  const modelo = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === perfil);
  expect(modelo, `${perfil} no catálogo da conta`).toBeTruthy();
  const r = await api.post('/agents', { perfilId: modelo.id, nome: `E2E q ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id);
  return r.corpo.id;
}
async function abrir(page: Page, id: string): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
}
/** As etapas abrem todas, como num agente já publicado (os cards obrigatórios do catálogo travariam a esteira). O resto é a resposta da API. */
async function comoPublicado(page: Page, id: string): Promise<void> {
  await page.route(`**/api/agents/${id}`, async (rota) => {
    if (rota.request().method() !== 'GET') return rota.continue();
    const resposta = await rota.fetch();
    const versaoPublicada = { id: 'e2e-versao', numero: 1, publicadaEm: '2026-12-18T12:00:00.000Z', autorNome: 'Teste E2E', nota: '' };
    await rota.fulfill({ response: resposta, json: { ...(await resposta.json()), estado: 'PUBLICADO', versaoPublicada } });
  });
}
const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
const interruptor = (page: Page, nome: string) => page.getByRole('switch', { name: nome, exact: true });
const cartao = (page: Page, nome: string) => page.locator('li.u-agente-habilidade').filter({ has: interruptor(page, nome) });
const ativas = async (id: string): Promise<string[]> => (await api.get(`/agents/${id}`)).corpo.config.habilidades.ativas;

test.describe('cliente', () => {
  test.beforeEach(async ({ context }) => entrarComo(context, 'alfa'));

  test('agente do catálogo: a habilidade ligada mostra "Quando o agente usa" com o texto da Upp, e nenhuma tela manda escrever a regra', async ({ page }) => {
    const id = await criar('SDR');
    const texto = (await api.get(`/agents/${id}`)).corpo.perfil.quandoUsar.transferir_para_equipe as string;
    expect(texto).toBeTruthy();
    await comoPublicado(page, id);
    await abrir(page, id);
    await etapa(page, /Regras/).click();
    await expect(page.getByRole('button', { name: 'Adicionar regra' })).toBeVisible();
    await expect(page.getByText('Diga aqui quando transferir')).toHaveCount(0);
    await etapa(page, /Habilidades/).click();
    await expect(interruptor(page, 'Transferir para equipe')).toBeChecked();
    await expect(cartao(page, 'Transferir para equipe').getByText(`Quando o agente usa: ${texto}`)).toBeVisible();
    await expect(page.getByText('Falta dizer quando transferir')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ir para Regras' })).toHaveCount(0);
    await expect(page.getByText(/quando as instruções mandarem/)).toHaveCount(0);
    await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'quando-usar-cliente.png'), fullPage: true });
  });

  test('sem texto no catálogo: diz que segue as regras e avisa; um tema a evitar também tira o aviso', async ({ page }) => {
    const id = await criar('Atendimento geral');
    await abrir(page, id);
    await etapa(page, /Habilidades/).click();
    await interruptor(page, 'Transferir para equipe').click();
    await expect(cartao(page, 'Transferir para equipe').getByText(SEM_TEXTO)).toBeVisible();
    await expect(cartao(page, 'Transferir para equipe').getByText('Falta dizer quando transferir')).toBeVisible();
    await etapa(page, /Regras/).click();
    await expect(page.getByText('Diga aqui quando transferir')).toBeVisible();
    await page.getByRole('button', { name: 'Adicionar tema' }).click();
    await page.getByRole('textbox', { name: 'Tema 1' }).fill('negociação de dívida');
    await expect(page.getByText('Diga aqui quando transferir')).toHaveCount(0);
    await etapa(page, /Habilidades/).click();
    await expect(page.getByText('Falta dizer quando transferir')).toHaveCount(0);
  });

  test('"Mover", "Anotar" e "Marcar resultado" só ligam com "Criar card"; desligar "Criar card" desliga as outras', async ({ page }) => {
    const id = await criar('Atendimento geral');
    await abrir(page, id);
    await etapa(page, /Habilidades/).click();
    for (const nome of ['Mover card no CRM', 'Anotar no card do CRM', 'Marcar card como ganho ou perdido']) {
      await expect(interruptor(page, nome)).toBeDisabled();
      await expect(cartao(page, nome).getByText('Para usar, ligue antes "Criar card no CRM".')).toBeVisible();
    }
    await interruptor(page, 'Criar card no CRM').click();
    await expect(page.getByText('Para usar, ligue antes "Criar card no CRM".')).toHaveCount(0);
    await interruptor(page, 'Anotar no card do CRM').click();
    await expect.poll(() => ativas(id)).toEqual(expect.arrayContaining(['criar_card_crm', 'anotar_card']));
    await interruptor(page, 'Criar card no CRM').click();
    await expect.poll(async () => (await ativas(id)).filter((k) => k.includes('card'))).toEqual([]);
    await expect(interruptor(page, 'Anotar no card do CRM')).toBeDisabled();
  });

  test('agente antigo com "Anotar" ligada sem "Criar card": avisa o que falta, não muda o rascunho e deixa desligar', async ({ page }) => {
    const id = await criar('Atendimento geral');
    await page.route(`**/api/agents/${id}`, async (rota) => {
      if (rota.request().method() !== 'GET') return rota.continue();
      const resposta = await rota.fetch();
      const corpo = await resposta.json();
      corpo.config.habilidades.ativas = [...corpo.config.habilidades.ativas, 'anotar_card'];
      await rota.fulfill({ response: resposta, json: corpo });
    });
    let gravou = 0;
    page.on('request', (r) => void (r.method() === 'PATCH' && r.url().includes('/draft') && gravou++));
    await abrir(page, id);
    await etapa(page, /Habilidades/).click();
    await expect(cartao(page, 'Anotar no card do CRM').getByText('Ligue também "Criar card no CRM", senão o agente não terá card para usar.')).toBeVisible();
    await expect(interruptor(page, 'Anotar no card do CRM')).toBeChecked();
    await expect(interruptor(page, 'Anotar no card do CRM')).toBeEnabled();
    expect(gravou).toBe(0);
  });

  test('Customer Success: "Criar card" e "Anotar" vêm desligadas, e "Criar card" aparece como sugerida', async ({ page }) => {
    const id = await criar('Customer Success');
    const lista = await ativas(id);
    expect(lista).not.toContain('criar_card_crm');
    expect(lista).not.toContain('anotar_card');
    await comoPublicado(page, id);
    await abrir(page, id);
    await etapa(page, /Habilidades/).click();
    await expect(cartao(page, 'Criar card no CRM').getByText('Sugerida para este agente')).toBeVisible();
    await expect(interruptor(page, 'Anotar no card do CRM')).toBeDisabled();
  });

  for (const gestor of ['Gestor de Atendimento', 'Gestor de Relatórios']) {
    test(`${gestor}: "Temas a evitar" não aparece na etapa Regras`, async ({ page }) => {
      await abrir(page, await criar(gestor));
      await irParaEtapa(page, 'Regras');
      await expect(page.getByRole('button', { name: 'Adicionar regra' })).toBeVisible();
      await expect(page.getByText('Temas a evitar')).toHaveCount(0);
    });
  }
});

test.describe('Área da Upp', () => {
  test.beforeEach(async ({ context, page }) => {
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 1000 });
  });

  test('Perfis: edita o "quando usar", e o modelo publicado sem empresa avisa até ser liberado', async ({ page }) => {
    const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'SDR');
    const { id: _i, tenantIds: _t, todasEmpresas: _e, criadoEm: _c, atualizadoEm: _a, ...def } = (await upp.get(`/profiles/${modelo.id}`)).corpo;
    const novo = await upp.post('/profiles', { ...def, nome: `E2E modelo ${sufixo()}`, situacaoCatalogo: 'PUBLICADO' });
    expect(novo.status, JSON.stringify(novo.corpo)).toBe(201);
    perfisCriados.push(novo.corpo.id);

    await page.goto(`/upp/perfis/${novo.corpo.id}`);
    await aguardarCasca(page);
    const aviso = page.getByText('Este modelo está publicado, mas nenhuma empresa consegue vê-lo. Libere na aba Empresas.');
    await expect(aviso).toBeVisible();

    await page.getByRole('tab', { name: /^Habilidades/ }).click();
    const campo = page.getByRole('textbox', { name: /^Quando o agente usa: Transferir para equipe/ });
    await expect(campo).toHaveValue(def.quandoUsar.transferir_para_equipe);
    await page.screenshot({ path: join(PASTA_EVIDENCIAS, 'quando-usar-upp.png'), fullPage: true });
    await campo.fill('Quando a pessoa pedir um vendedor.');
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect(page.getByText('Perfil salvo.')).toBeVisible();
    expect((await upp.get(`/profiles/${novo.corpo.id}`)).corpo.quandoUsar).toEqual({ ...def.quandoUsar, transferir_para_equipe: 'Quando a pessoa pedir um vendedor.' });

    await page.getByRole('button', { name: 'Abrir Empresas' }).click();
    await page.getByRole('checkbox').first().check({ force: true });
    await page.getByRole('button', { name: 'Salvar disponibilidade' }).click();
    await expect(page.getByText('Disponibilidade do perfil atualizada.')).toBeVisible();
    await expect(aviso).toHaveCount(0);
  });

  test('Provedores: ao mudar a tabela de faixas, avisa que os agentes que já existem continuam com o modelo atual', async ({ page }) => {
    await page.goto('/provedores');
    await aguardarCasca(page);
    await page.getByRole('button', { name: 'Editar OpenAI' }).click();
    const gaveta = page.getByRole('dialog', { name: 'Editar provedor' });
    const aviso = gaveta.getByText('Agentes que já existem continuam com o modelo atual.');
    await expect(gaveta.getByRole('switch', { name: 'Escolha por faixas' })).toBeVisible();
    await expect(aviso).toHaveCount(0);
    await gaveta.getByRole('switch', { name: 'Escolha por faixas' }).click();
    await expect(aviso).toBeVisible();
    await gaveta.getByRole('button', { name: 'Cancelar' }).click();
  });
});
