// Esteira de criação (DEV-361, fase 1) sobre o editor que veio do #38 e do #39: perguntas na etapa "Quem é o agente", cards com "Adicionar
// resposta" e o nome vazio como pendência de publicação. O nome vazio NÃO trava o "Próxima etapa" na criação: só trava a publicação.
// O teste cria o próprio perfil de catálogo (como a Upp, pela API) para não depender do banco de desenvolvimento.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, entrarComo, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let upp: ClienteApi;
let definicao: Record<string, unknown>;
let perfilId = '';
const criados: string[] = [];

const PERGUNTA = 'Quem o agente deve priorizar?';
const proxima = (page: Page) => page.getByRole('button', { name: 'Próxima etapa' });
const etapaAtual = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' }).locator('[aria-current="step"] .u-editor__etapa-nome');

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  upp = await clienteApi('upp');
  const modelo = (await upp.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'Pré-vendas');
  const { id: _id, todasEmpresas: _t, tenantIds: _e, criadoEm: _c, atualizadoEm: _a, ...base } = modelo;
  const { 'objetivo.descricao': _d, ...permissoes } = base.permissoes as Record<string, string>;
  definicao = {
    ...base,
    nome: `ZZ E2E esteira ${sufixo()}`,
    ativo: true,
    situacaoCatalogo: 'PUBLICADO',
    // O id `qualificar` é do SDR: o agente entra na esteira com avisos de campo recomendado vazio.
    objetivos: [{ id: 'qualificar', titulo: 'Qualificar contatos', descricao: 'Entende o interesse.', exemplos: [], perguntas: [{ id: 'foco', texto: PERGUNTA, tipo: 'texto' }] }],
    permissoes: { ...permissoes, 'objetivo.id': 'edicao', 'objetivo.respostas': 'edicao' },
    padroes: { ...base.padroes, objetivo: { id: null, respostas: {} } },
  };
  const criado = await upp.post('/profiles', definicao);
  expect(criado.status, JSON.stringify(criado.corpo)).toBe(201);
  perfilId = criado.corpo.id;
  const liberado = await upp.put(`/profiles/${perfilId}/tenants`, { todasEmpresas: true, tenantIds: [] });
  expect(liberado.status, JSON.stringify(liberado.corpo)).toBe(200);
});

test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
  if (perfilId) await upp.put(`/profiles/${perfilId}`, { ...definicao, ativo: false });
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

test('criação: o nome vazio não trava o "Próxima etapa", só a publicação; as respostas da etapa "Quem é" seguem junto', async ({ page }) => {
  const r = await api.post('/agents', { perfilId, nome: `E2E esteira ${sufixo()}` });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  const id = r.corpo.id as string;
  criados.push(id);
  expect(r.corpo.config.identidade.nome).toBe('');

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${id}`);
  await aguardarCasca(page);
  await expect(etapaAtual(page)).toHaveText('Quem é');

  // O nome vazio é pendência que só trava a publicação.
  const v = (await api.get(`/agents/${id}/validation`)).corpo;
  const pendencias = (v.etapas as Array<{ pendencias: Array<{ codigo: string; bloqueia?: string }> }>).flatMap((e) => e.pendencias);
  expect(pendencias.find((p) => p.codigo === 'NOME_OBRIGATORIO')?.bloqueia).toBe('publicacao');
  expect(v.podePublicar).toBe(false);

  // Etapa "Quem é o agente": escolhe o objetivo, responde a pergunta e segue.
  // Com um objetivo só o catálogo já o escolhe; se não estiver escolhido, escolhe aqui.
  const objetivo = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio', { name: /Qualificar contatos/ });
  if (!(await objetivo.isChecked())) {
    const salvou = page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());
    await objetivo.check({ force: true });
    await salvou;
  }
  const salvouResposta = page.waitForResponse((x) => x.url().includes(`/agents/${id}/draft`) && x.request().method() === 'PATCH' && x.ok());
  await page.getByRole('textbox', { name: new RegExp(PERGUNTA) }).fill('Quem pede orçamento.');
  await salvouResposta;
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Identidade');

  // Identidade com o nome vazio: o "Próxima etapa" avança para o Tom, sem mensagem de trava.
  await expect(page.getByRole('textbox', { name: /Nome do agente/ })).toHaveValue('');
  await proxima(page).click();
  await expect(etapaAtual(page)).toHaveText('Tom');
  await expect(page.getByRole('alert').filter({ hasText: 'Para continuar' })).toHaveCount(0);

  // O resto da esteira abre em ordem; onde há campo recomendado vazio, o "Estou ciente" libera o avanço.
  for (const proximaEtapa of ['Produtos', 'Regras', 'Conhecimento', 'Habilidades', 'Modelo de IA']) {
    await proxima(page).click();
    // Ou o aviso aparece (e o "Estou ciente" libera o avanço), ou a etapa seguinte abre direto.
    const ciente = page.getByRole('button', { name: 'Estou ciente' });
    const seguinte = page.getByRole('navigation', { name: 'Etapas do agente' }).locator('[aria-current="step"]').filter({ hasText: proximaEtapa });
    await expect(ciente.or(seguinte)).toBeVisible();
    if (await ciente.isVisible()) {
      await ciente.click();
      await proxima(page).click();
    }
    await expect(etapaAtual(page)).toHaveText(proximaEtapa);
  }

  // Continua sem poder publicar: o nome vazio ainda trava a publicação.
  expect((await api.get(`/agents/${id}/validation`)).corpo.podePublicar).toBe(false);
  expect(((await api.get(`/agents/${id}`)).corpo.config.objetivo.respostas as Record<string, string>).foco).toBe('Quem pede orçamento.');
});
