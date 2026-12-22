// PASSO 2 e 3 (João, 21/12): temas a evitar e "Sempre mencionar" (etapa Regras) e as pendências da saudação (SAU-3).
// Os textos conferidos aqui foram aprovados pelo João em 21/12 (validacao-publicacao.ts, EtapaRegras.tsx).
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, clienteApiDaEmpresa, criarAgenteRascunho, entrarComo, entrarComoEmpresa, irParaEtapa, sufixo, type ClienteApi } from './ajudantes';

const MSG_TEMAS = 'Os temas a evitar precisam da transferência de atendimento. Ligue a transferência ou apague os temas.';
const MSG_EMPRESA = 'Publique os dados da empresa antes de publicar o agente.';
const MSG_SAUDACAO = 'Escreva a saudação que o agente usa no início da conversa.';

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

async function novoAgente(page: Page, modelo: string): Promise<string> {
  const perfil = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === modelo);
  expect(perfil, `${modelo} no catálogo da conta`).toBeTruthy();
  const r = await api.post('/agents', { perfilId: perfil.id, nome: `E2E respostas padrão ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  criados.push(r.corpo.id as string);
  await page.setViewportSize({ width: 1440, height: 900 });
  return r.corpo.id as string;
}

const salvou = (page: Page, id: string) => page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());

/** Liga ou desliga a transferência para equipe pela API (a tela de habilidades tem a sua própria cobertura). */
async function transferir(id: string, ligada: boolean) {
  const det = (await api.get(`/agents/${id}`)).corpo;
  const ativas = (det.config.habilidades.ativas as string[]).filter((h) => h !== 'transferir_para_equipe');
  if (ligada) ativas.push('transferir_para_equipe');
  const r = await api.patch(`/agents/${id}/draft`, { patch: { 'habilidades.ativas': ativas }, revisaoBase: det.revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
}

async function pendencias(id: string, codigo: string) {
  const v = (await api.get(`/agents/${id}/validation`)).corpo;
  return {
    achadas: (v.etapas as Array<{ id: string; pendencias: Array<{ codigo: string; campo: string | null; bloqueia?: string }> }>).flatMap((e) => e.pendencias.filter((p) => p.codigo === codigo).map((p) => ({ etapa: e.id, ...p }))),
    v,
  };
}

test('temas a evitar: cadastra com a transferência desligada (salva), vê a pendência, religa e a pendência some', async ({ page }) => {
  const id = await novoAgente(page, 'Atendimento geral');
  await transferir(id, false);
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Regras');

  // Transferência desligada: o campo orienta a ligar, mas os temas já gravados continuam valendo (o rascunho salva).
  await expect(page.getByText('Ligue a transferência de atendimento em Habilidades para cadastrar temas a evitar.')).toBeVisible();
  await api.patch(`/agents/${id}/draft`, { patch: { 'regras.temasEvitar': ['Negociação de dívida'] }, revisaoBase: (await api.get(`/agents/${id}`)).corpo.revisaoRascunho });
  await page.reload();
  await aguardarCasca(page);
  await irParaEtapa(page, 'Regras');
  const { achadas, v } = await pendencias(id, 'TEMAS_SEM_TRANSFERENCIA');
  expect(achadas).toEqual([expect.objectContaining({ etapa: 'regras', campo: 'regras.temasEvitar', bloqueia: 'publicacao' })]);
  expect(v.podePublicar).toBe(false);
  expect(v.podeTestar).toBe(true);
  await expect(page.getByText(MSG_TEMAS).first()).toBeVisible();

  // Religa: a pendência some. Agora o cliente cadastra mais um tema pela tela.
  await transferir(id, true);
  await expect.poll(async () => (await pendencias(id, 'TEMAS_SEM_TRANSFERENCIA')).achadas).toEqual([]);
  await page.reload();
  await aguardarCasca(page);
  await irParaEtapa(page, 'Regras');
  await expect(page.getByText(MSG_TEMAS)).toHaveCount(0);
  await page.getByRole('button', { name: 'Adicionar tema' }).click();
  const s = salvou(page, id);
  await page.getByRole('textbox', { name: 'Tema 2', exact: true }).fill('Política');
  await s;
  const regras = (await api.get(`/agents/${id}`)).corpo.config.regras;
  expect(regras.temasEvitar).toEqual(['Negociação de dívida', 'Política']);

  // "Sempre mencionar" também grava, e não depende da transferência.
  await page.getByRole('button', { name: 'Adicionar informação' }).click();
  const s2 = salvou(page, id);
  await page.getByRole('textbox', { name: 'Informação 1', exact: true }).fill('Garantia de 12 meses');
  await s2;
  expect((await api.get(`/agents/${id}`)).corpo.config.regras.informacoesMencionar).toEqual(['Garantia de 12 meses']);

  // Desligar de novo traz a pendência de volta; apagar os temas a resolve.
  await transferir(id, false);
  expect((await pendencias(id, 'TEMAS_SEM_TRANSFERENCIA')).achadas).toHaveLength(1);
  const det = (await api.get(`/agents/${id}`)).corpo;
  await api.patch(`/agents/${id}/draft`, { patch: { 'regras.temasEvitar': [] }, revisaoBase: det.revisaoRascunho });
  expect((await pendencias(id, 'TEMAS_SEM_TRANSFERENCIA')).achadas).toEqual([]);
});

test('saudação vazia: pendência na identidade que trava só a publicação; escrever a saudação resolve', async ({ page }) => {
  const id = await novoAgente(page, 'Atendimento geral');
  const det = (await api.get(`/agents/${id}`)).corpo;
  const r = await api.patch(`/agents/${id}/draft`, { patch: { 'identidade.saudacao': '' }, revisaoBase: det.revisaoRascunho });
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  const { achadas, v } = await pendencias(id, 'SAUDACAO_OBRIGATORIA');
  expect(achadas).toEqual([expect.objectContaining({ etapa: 'identidade', campo: 'identidade.saudacao', bloqueia: 'publicacao' })]);
  expect(v.podePublicar).toBe(false);
  expect(v.podeTestar).toBe(true);

  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Como o seu agente se apresenta');
  await expect(page.getByText(MSG_SAUDACAO).first()).toBeVisible();
  const campo = page.getByRole('textbox', { name: /Saudação/ });
  const s = salvou(page, id);
  await campo.fill('Olá! Como posso ajudar?');
  await s;
  await expect.poll(async () => (await pendencias(id, 'SAUDACAO_OBRIGATORIA')).achadas).toEqual([]);
  await expect(page.getByText(MSG_SAUDACAO)).toHaveCount(0);
});

test('empresa nunca publicada: pendência geral com link para "Sobre a empresa", só a publicação; publicar a empresa resolve', async ({ page, context }) => {
  // Empresa nova pela Upp: o estado "nunca publicada" só existe antes da primeira publicação.
  const upp = await clienteApi('upp');
  const empresa = { id: randomUUID(), nome: `E2E Empresa EMP-5 ${sufixo()}` };
  expect([200, 201]).toContain((await upp.post('/tenants', { company: empresa.id, nome: empresa.nome })).status);
  expect((await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true })).status).toBe(200);
  const gestor = await clienteApiDaEmpresa(empresa.id);
  const agente = await criarAgenteRascunho(gestor, `E2E EMP-5 ${sufixo()}`);
  try {
    const achar = async () => {
      const v = (await gestor.get(`/agents/${agente.id}/validation`)).corpo;
      return { v, p: (v.etapas as Array<{ id: string; pendencias: Array<{ codigo: string; campo: string | null; bloqueia?: string; referencia?: string; mensagem: string }> }>).flatMap((e) => e.pendencias.filter((x) => x.codigo === 'EMPRESA_NAO_PUBLICADA').map((x) => ({ etapa: e.id, ...x }))) };
    };
    const { v, p } = await achar();
    expect(p).toEqual([expect.objectContaining({ etapa: 'revisao', campo: null, bloqueia: 'publicacao', referencia: 'empresa', mensagem: MSG_EMPRESA })]);
    expect(v.podePublicar).toBe(false);
    expect(v.podeTestar).toBe(true);

    await entrarComoEmpresa(context, empresa.id);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/agentes/${agente.id}`);
    await aguardarCasca(page);
    const motivo = page.locator('.u-editor__motivo-detalhe');
    await expect(motivo.getByText(MSG_EMPRESA)).toBeVisible();
    await expect(motivo.getByRole('link', { name: 'Abrir os dados da empresa' })).toHaveAttribute('href', '/empresa');

    // Publica os dados da empresa (precisam de razão social, nome fantasia e CNPJ): a pendência some.
    const rev = (await gestor.get('/tenants/atual/empresa')).corpo.rascunho.revisao as number;
    const gravou = await gestor.patch('/tenants/atual/empresa', { revisaoBase: rev, setor: 'Varejo', razaoSocial: `Razão ${sufixo()}`, nomeFantasia: `Fantasia ${sufixo()}`, cnpj: '11222333000181' });
    expect(gravou.status, JSON.stringify(gravou.corpo)).toBe(200);
    expect([200, 201]).toContain((await gestor.post('/tenants/atual/empresa/publish', { nota: 'Primeira versão' })).status);
    expect((await achar()).p).toEqual([]);
    await page.reload();
    await aguardarCasca(page);
    await expect(page.getByText(MSG_EMPRESA)).toHaveCount(0);
  } finally {
    await arquivarAgente(gestor, agente.id);
  }
});
