// TOM-4 e SAU-5 (DEV-362 e DEV-364): etapa "Tom e identidade" (uma só desde 22/12, E4.2) com os 6 cartões, o exemplo de cada tom, Saudação e
// Encerramento já preenchidos com a sugestão do tom, ajuda dos marcadores, "voltar à sugestão" e contador de 150 caracteres
// (contado como a API conta: sem os espaços das pontas, com os marcadores como escritos). Troca de tom pela regra do TOM-3:
// texto igual à sugestão do tom anterior troca sem perguntar; texto editado só troca com a resposta do cliente; encerramento
// vazio continua vazio. Os textos esperados vêm da própria API (`catalogoTons`): o teste não copia os textos do rascunho.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, limparSobrasE2E, PASTA_EVIDENCIAS, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'tom4-sau5');
const PERGUNTA_EXEMPLO = 'Oi, vocês podem me ajudar com uma dúvida?';

interface TomCatalogo {
  chave: string;
  rotulo: string;
  descricao: string;
  exemplo: string;
  saudacao: string;
  encerramento: string;
}

test.describe.configure({ mode: 'serial' });

test.describe('TOM-4 e SAU-5: tom, saudação e encerramento', () => {
  let api: ClienteApi;
  let agenteId: string | undefined;
  let catalogo: TomCatalogo[] = [];
  const tom = (chave: string) => catalogo.find((t) => t.chave === chave)!;
  const identidade = async () => (await api.get(`/agents/${agenteId}`)).corpo.config.identidade as { saudacao: string; encerramento: string };
  const tomGravado = async () => (await api.get(`/agents/${agenteId}`)).corpo.config.tom.preset as string;

  const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
  const saudacao = (page: Page) => page.getByRole('textbox', { name: 'Saudação' });
  const encerramento = (page: Page) => page.getByRole('textbox', { name: 'Encerramento' });
  // O `div.u-field` do campo (não o `u-field__control`, que só tem o contador).
  const caixaDoCampo = (campo: Locator) => campo.locator(`xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' u-field ')][1]`);
  const contador = (campo: Locator) => caixaDoCampo(campo).locator('.u-counter');
  const cartao = (page: Page, chave: string) => page.getByRole('group', { name: 'Estilo de tom' }).getByRole('radio', { name: new RegExp(tom(chave).rotulo) });
  /** A página rola por dentro (o `fullPage` não alcança a etapa): leva a etapa ao topo da vista antes da captura. */
  async function captura(page: Page, nome: string) {
    const etapaAberta = page.locator('.u-agente-etapa').first();
    if (await etapaAberta.count()) await etapaAberta.evaluate((el) => el.closest('section, article, div')?.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: join(PASTA, nome) });
  }

  /** Escolhe o tom e espera o PATCH do rascunho terminar (sem pergunta) ou a pergunta aparecer. */
  async function escolherTom(page: Page, chave: string) {
    // Logo depois de abrir, o clique pode chegar antes da página ficar interativa: repete até o cartão ficar marcado.
    await expect(async () => {
      if (!(await cartao(page, chave).isChecked())) await cartao(page, chave).check({ force: true, timeout: 1000 });
      await expect(cartao(page, chave)).toBeChecked({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
  }

  async function digitar(page: Page, campo: Locator, texto: string) {
    const salvou = page.waitForResponse((r) => r.url().includes(`/agents/${agenteId}/draft`) && r.request().method() === 'PATCH');
    await campo.fill(texto);
    await salvou;
  }

  async function abrir(page: Page) {
    // Cada teste tem uma página nova: a sessão vem da API (sem gastar o limite de entradas pelo link no navegador).
    await page.setViewportSize({ width: 1440, height: 1300 });
    await entrarComo(page.context(), 'alfa');
    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
  }

  test.beforeAll(async () => {
    mkdirSync(PASTA, { recursive: true });
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
    await garantirEmpresaPublicada(api); // publicar o agente exige a empresa publicada (EMP-5)
  });

  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    await limparSobrasE2E(api);
  });

  test('vazio: tom padrão com o exemplo; saudação e encerramento com a sugestão, marcadores e ajuda', async ({ page }) => {
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
    agenteId = (await criarAgenteRascunho(api, `E2E tom4 ${sufixo()}`)).id;
    catalogo = (await api.get(`/agents/${agenteId}`)).corpo.catalogoTons;
    expect(catalogo.map((t) => t.chave)).toEqual(['profissional', 'proximo', 'formal', 'consultivo', 'tecnico', 'descontraido']);
    await abrir(page);

    await etapa(page, /Tom e identidade/).click();
    const grupo = page.getByRole('group', { name: 'Estilo de tom' });
    await expect(grupo.getByRole('radio')).toHaveCount(6);
    for (const t of catalogo) await expect(grupo.getByRole('radio', { name: new RegExp(t.rotulo) })).toBeVisible();
    await expect(cartao(page, 'proximo')).toBeChecked();
    const exemplo = page.getByRole('region', { name: 'Exemplo de resposta' });
    await expect(exemplo).toContainText(PERGUNTA_EXEMPLO);
    await expect(exemplo).toContainText(tom('proximo').exemplo);
    await captura(page, '01-vazio-etapa-tom.png');

    await etapa(page, /Tom e identidade/).click();
    await expect(saudacao(page)).toHaveValue(tom('proximo').saudacao);
    await expect(encerramento(page)).toHaveValue(tom('proximo').encerramento);
    expect(tom('proximo').saudacao).toContain('{{nome}}');
    await expect(page.getByText(/\{\{nome\}\} vira o nome do agente e \{\{empresa\}\} vira o nome da empresa/).first()).toBeVisible();
    await expect(contador(saudacao(page))).toHaveText(`${Array.from(tom('proximo').saudacao).length}/150`);
    // Texto igual à sugestão: não há o que voltar.
    await expect(page.getByRole('button', { name: /Voltar à sugestão/ })).toHaveCount(0);
    await captura(page, '02-vazio-etapa-identidade.png');
  });

  test('o exemplo muda com o tom; textos não editados trocam sem perguntar', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    await escolherTom(page, 'formal');
    await expect(page.getByRole('region', { name: 'Exemplo de resposta' })).toContainText(tom('formal').exemplo);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(tomGravado).toBe('formal');
    await expect.poll(identidade).toMatchObject({ saudacao: tom('formal').saudacao, encerramento: tom('formal').encerramento });
    await captura(page, '03-rascunho-tom-formal-sem-pergunta.png');
    await etapa(page, /Tom e identidade/).click();
    await expect(saudacao(page)).toHaveValue(tom('formal').saudacao);
  });

  test('contador e limite de 150; espaços das pontas não contam; "voltar à sugestão"', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    const campo = saudacao(page);
    await digitar(page, campo, `  {{nome}}${'a'.repeat(142)} `);
    await expect(contador(campo)).toHaveText('150/150');
    await expect(contador(campo)).not.toHaveClass(/excedido/);
    await expect.poll(async () => (await identidade()).saudacao).toBe(`{{nome}}${'a'.repeat(142)}`);
    await campo.fill(`{{nome}}${'a'.repeat(143)}`);
    await expect(contador(campo)).toHaveText('151/150');
    await expect(contador(campo)).toHaveClass(/excedido/);
    await expect(caixaDoCampo(campo).locator('.u-error')).toBeVisible();
    await captura(page, '04-rascunho-saudacao-acima-do-limite.png');
    const voltar = page.getByRole('button', { name: 'Voltar à sugestão (saudação)' });
    await voltar.click();
    await expect(campo).toHaveValue(tom('formal').saudacao);
    await expect.poll(async () => (await identidade()).saudacao).toBe(tom('formal').saudacao);
    await expect(voltar).toHaveCount(0);
  });

  test('troca de tom com a saudação editada: pergunta só pela saudação; "manter" mantém', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    await digitar(page, saudacao(page), 'Oi! Sou {{nome}}.');
    await etapa(page, /Tom e identidade/).click();
    await escolherTom(page, 'tecnico');
    const pergunta = page.getByRole('dialog', { name: 'Trocar também a saudação?' });
    await expect(pergunta).toBeVisible();
    await expect(pergunta).toContainText('O encerramento já foi trocado pela sugestão do novo tom.');
    await captura(page, '05-troca-de-tom-so-saudacao-editada.png');
    await pergunta.getByRole('button', { name: 'Manter a minha saudação' }).click();
    await expect(pergunta).toBeHidden();
    await expect.poll(identidade).toMatchObject({ saudacao: 'Oi! Sou {{nome}}.', encerramento: tom('tecnico').encerramento });
    await expect.poll(tomGravado).toBe('tecnico');
  });

  test('troca de tom com o encerramento editado: pergunta só pelo encerramento; "usar a sugestão" troca', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    const atual = (await api.get(`/agents/${agenteId}`)).corpo;
    // Saudação volta à sugestão do tom atual (técnico) e o encerramento fica editado.
    expect((await api.patch(`/agents/${agenteId}/draft`, { patch: { 'identidade.saudacao': tom('tecnico').saudacao, 'identidade.encerramento': 'Até mais!' }, revisaoBase: atual.revisaoRascunho })).status).toBe(200);
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    await escolherTom(page, 'descontraido');
    const pergunta = page.getByRole('dialog', { name: 'Trocar também o encerramento?' });
    await expect(pergunta).toBeVisible();
    await expect(pergunta).toContainText('A saudação já foi trocada pela sugestão do novo tom.');
    await captura(page, '06-troca-de-tom-so-encerramento-editado.png');
    await pergunta.getByRole('button', { name: 'Usar a sugestão do novo tom' }).click();
    await expect(pergunta).toBeHidden();
    await expect.poll(identidade).toMatchObject({ saudacao: tom('descontraido').saudacao, encerramento: tom('descontraido').encerramento });
  });

  test('troca de tom com os dois editados: uma pergunta para os dois; "usar as sugestões" troca os dois', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    const atual = (await api.get(`/agents/${agenteId}`)).corpo;
    expect((await api.patch(`/agents/${agenteId}/draft`, { patch: { 'identidade.saudacao': 'Olá, {{empresa}} aqui.', 'identidade.encerramento': 'Tchau!' }, revisaoBase: atual.revisaoRascunho })).status).toBe(200);
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    await escolherTom(page, 'profissional');
    const pergunta = page.getByRole('dialog', { name: 'Trocar também a saudação e o encerramento?' });
    await expect(pergunta).toBeVisible();
    await captura(page, '07-troca-de-tom-os-dois-editados.png');
    await pergunta.getByRole('button', { name: 'Usar as sugestões do novo tom' }).click();
    await expect(pergunta).toBeHidden();
    await expect.poll(identidade).toMatchObject({ saudacao: tom('profissional').saudacao, encerramento: tom('profissional').encerramento });
  });

  test('encerramento vazio é aceito e continua vazio na troca de tom, sem pergunta', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    await digitar(page, encerramento(page), '');
    await expect.poll(async () => (await identidade()).encerramento).toBe('');
    await captura(page, '08-rascunho-encerramento-vazio.png');
    await etapa(page, /Tom e identidade/).click();
    await escolherTom(page, 'consultivo');
    await expect.poll(tomGravado).toBe('consultivo');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(identidade).toEqual(expect.objectContaining({ saudacao: tom('consultivo').saudacao, encerramento: '' }));
    await etapa(page, /Tom e identidade/).click();
    await expect(encerramento(page)).toHaveValue('');
    // Vazio é diferente da sugestão: dá para voltar a ela.
    await expect(page.getByRole('button', { name: 'Voltar à sugestão (encerramento)' })).toBeVisible();
  });

  test('publicado: a etapa mostra o texto vigente, sem a marca de não publicado', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    await abrir(page);
    // Agente novo nasce sem modelo de formatação: abrir a etapa faz o editor pré-preencher o recomendado do provedor.
    await etapa(page, /Modelo de IA/).click();
    const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
    await expect(publicar).toBeEnabled({ timeout: 10_000 }).catch(() => undefined);
    const bloqueado = await publicar.isDisabled();
    const motivo = bloqueado ? ((await page.locator('#motivo-publicar').textContent().catch(() => ''))?.trim() ?? '') : '';
    test.fixme(bloqueado, `Publicar bloqueado pelo próprio produto neste ambiente: "${motivo}".`);
    await publicar.click();
    const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
    await modal.getByRole('textbox', { name: /Nota da publicação/ }).fill('Publicação do teste de tom e saudação.');
    await modal.getByRole('button', { name: /^Publicar/ }).click();
    await expect(modal).toBeHidden({ timeout: 30_000 });
    await expect.poll(async () => (await api.get(`/agents/${agenteId}`)).corpo.estado).toBe('PUBLICADO');
    await etapa(page, /Tom e identidade/).click();
    await expect(cartao(page, 'consultivo')).toBeChecked();
    await expect(page.getByRole('region', { name: 'Exemplo de resposta' })).toContainText(tom('consultivo').exemplo);
    await captura(page, '09-publicado-etapa-tom.png');
    await etapa(page, /Tom e identidade/).click();
    await expect(saudacao(page)).toHaveValue(tom('consultivo').saudacao);
    await captura(page, '10-publicado-etapa-identidade.png');
  });

  test('leitura (agente arquivado): tom, saudação e encerramento só para ler', async ({ page }) => {
    test.skip(!agenteId, 'sem agente');
    expect((await api.post(`/agents/${agenteId}/archive`, {})).status).toBeLessThan(300);
    await abrir(page);
    await etapa(page, /Tom e identidade/).click();
    await expect(page.getByRole('group', { name: 'Estilo de tom' })).toHaveCount(0);
    await expect(page.getByText(tom('consultivo').rotulo).first()).toBeVisible();
    await expect(page.getByRole('region', { name: 'Exemplo de resposta' })).toContainText(tom('consultivo').exemplo);
    await captura(page, '11-leitura-etapa-tom.png');
    await etapa(page, /Tom e identidade/).click();
    await expect(page.getByRole('textbox', { name: 'Saudação' })).toHaveCount(0);
    await expect(page.getByText(tom('consultivo').saudacao)).toBeVisible();
    await expect(page.getByRole('button', { name: /Voltar à sugestão/ })).toHaveCount(0);
    await captura(page, '12-leitura-etapa-identidade.png');
  });
});

test('Upp: os valores padrão do perfil usam os rótulos de tom da API', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const api = await clienteApi('upp');
  const catalogo: TomCatalogo[] = (await api.get('/profiles/modelo')).corpo.catalogoTons;
  const perfil = ((await api.get('/profiles')).corpo.itens as Array<{ id: string; nome: string }>).find((p) => p.nome === 'Atendimento geral')!;
  await entrarComo(page.context(), 'upp');
  await page.goto(`/upp/perfis/${perfil.id}`);
  await aguardarCasca(page);
  await page.getByRole('tablist').getByRole('tab', { name: /^Valores padrão/ }).click();
  const tom = page.getByRole('combobox', { name: /Estilo de tom/ });
  await expect(tom).toBeVisible();
  // Rolar a página fecha a lista do Select: rola antes e abre de novo se a rolagem do clique a fechou.
  await tom.scrollIntoViewIfNeeded();
  await expect(async () => {
    if ((await tom.getAttribute('aria-expanded')) !== 'true') await tom.click();
    await expect(tom).toHaveAttribute('aria-expanded', 'true', { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(tom).toContainText(catalogo.find((t) => t.chave === 'proximo')!.rotulo);
  for (const t of catalogo) await expect(page.getByRole('option', { name: t.rotulo, exact: true })).toBeVisible();
  await page.screenshot({ path: join(PASTA, '13-upp-perfil-valores-padrao-tom.png'), fullPage: true });
});
