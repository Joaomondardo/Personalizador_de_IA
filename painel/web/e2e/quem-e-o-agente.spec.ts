// DEV-364 "Quem é o agente": a primeira etapa do editor mostra o agente do catálogo, a escolha do objetivo na lista da Upp e,
// depois de escolher, as perguntas-guia, os exemplos e o texto curto (300). Os estados da seção 4.1 da especificação, com capturas.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { join } from 'node:path';
import { aguardarCasca, arquivarAgente, PASTA_EVIDENCIAS, clienteApi, entrarComo, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
const criados: string[] = [];
const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
// O cartão da etapa inteiro (a página rola por dentro, então a captura de tela cheia cortaria o fim da etapa).
const foto = (page: Page, nome: string) => page.locator('section.u-editor__cartao').screenshot({ path: join(PASTA_EVIDENCIAS, 'quem-e-o-agente', `${nome}.png`) });

interface PerfilCatalogo {
  id: string;
  nome: string;
  objetivos: Array<{ id: string; titulo: string; perguntasGuia: string[]; exemplos: string[] }>;
  obrigatorios: string[];
}

test.beforeAll(async () => {
  api = await clienteApi('alfa');
});

test.afterAll(async () => {
  for (const id of criados) await arquivarAgente(api, id);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
});

async function perfilCom(filtro: (p: PerfilCatalogo) => boolean): Promise<PerfilCatalogo | undefined> {
  const r = await api.get('/profiles');
  return (r.corpo?.itens as PerfilCatalogo[] | undefined)?.find(filtro);
}

async function abrirAgenteDe(page: Page, perfil: PerfilCatalogo): Promise<string> {
  const r = await api.post('/agents', { perfilId: perfil.id, nome: `E2E quem ${sufixo()}` });
  expect(r.status).toBe(201);
  criados.push(r.corpo.id);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/agentes/${r.corpo.id}`);
  await aguardarCasca(page);
  await expect(etapa(page, /Quem é/)).toHaveAttribute('aria-current', 'step');
  return r.corpo.id as string;
}

test('vários objetivos: escolhe na lista, vê as perguntas-guia e o texto curto aparece; a pendência some', async ({ page }) => {
  const perfil = await perfilCom((p) => p.objetivos.length > 1);
  test.skip(!perfil, 'Nenhum agente do catálogo com mais de um objetivo nesta conta.');
  const id = await abrirAgenteDe(page, perfil!);
  await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toBeVisible();
  await expect(page.getByText(perfil!.nome, { exact: true }).first()).toBeVisible();
  const grupo = page.getByRole('group', { name: /Escolha o que este agente/ });
  await expect(grupo.getByRole('radio')).toHaveCount(perfil!.objetivos.length);
  // Vazio: nada escolhido e o texto curto ainda não aparece.
  await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toHaveCount(0);
  if (perfil!.obrigatorios.includes('objetivo.id')) {
    const v = await api.get(`/agents/${id}/validation`);
    const quem = (v.corpo.etapas as Array<{ id: string; pendencias: Array<{ codigo: string }> }>).find((e) => e.id === 'quem');
    expect(quem?.pendencias.map((p) => p.codigo)).toContain('OBJETIVO_OBRIGATORIO');
  }
  await foto(page, '1-vazio');

  const alvo = perfil!.objetivos[0]!;
  const salvou = page.waitForResponse((r) => r.url().includes(`/agents/${id}/draft`) && r.request().method() === 'PATCH' && r.ok());
  await grupo.getByRole('radio', { name: new RegExp(alvo.titulo) }).check({ force: true });
  await salvou;
  if (alvo.perguntasGuia.length) await expect(page.getByText('Para completar, pense em:')).toBeVisible();
  if (alvo.exemplos.length) await expect(page.getByText('Exemplos:', { exact: true })).toBeVisible();
  const detalhes = page.getByRole('textbox', { name: /Detalhes do objetivo/ });
  await expect(detalhes).toBeVisible();
  // O limite é o mesmo para todos (300).
  await expect(page.getByText('0/300')).toBeVisible();
  // Com o objetivo escolhido, o aviso (ou a pendência) da etapa some depois que a validação volta.
  await expect(page.getByText('Escolha um objetivo para o agente saber o que priorizar.')).toHaveCount(0);
  await expect(page.getByText('Escolha o objetivo do agente antes de publicar.')).toHaveCount(0);
  await foto(page, '2-escolhido');

  const detalhe = await api.get(`/agents/${id}`);
  expect(detalhe.corpo.config.objetivo.id).toBe(alvo.id);
  const v = await api.get(`/agents/${id}/validation`);
  const quem = (v.corpo.etapas as Array<{ id: string; pendencias: Array<{ codigo: string }> }>).find((e) => e.id === 'quem');
  expect(quem?.pendencias.map((p) => p.codigo) ?? []).not.toContain('OBJETIVO_OBRIGATORIO');
});

test('catálogo sem objetivos: só "Sobre este agente" e o texto curto', async ({ page }) => {
  const perfil = await perfilCom((p) => p.objetivos.length === 0);
  test.skip(!perfil, 'Nenhum agente do catálogo sem objetivos nesta conta.');
  await abrirAgenteDe(page, perfil!);
  await expect(page.getByRole('heading', { name: 'Sobre este agente' })).toBeVisible();
  await expect(page.getByRole('group', { name: /Escolha o que este agente/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toBeVisible();
  await foto(page, '3-sem-objetivos');
});

test('um objetivo só no catálogo: o agente já nasce com ele escolhido', async ({ page }) => {
  const perfil = await perfilCom((p) => p.objetivos.length === 1);
  test.skip(!perfil, 'Nenhum agente do catálogo com um objetivo só nesta conta.');
  await abrirAgenteDe(page, perfil!);
  await expect(page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio', { name: new RegExp(perfil!.objetivos[0]!.titulo) })).toBeChecked();
  await expect(page.getByRole('textbox', { name: /Detalhes do objetivo/ })).toBeVisible();
  await foto(page, '4-um-objetivo');
});
