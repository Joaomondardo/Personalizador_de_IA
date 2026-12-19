// Roteiro manual da etapa 4 (docs/fundacao.md, secao 3, verificacao 3), feito pelo navegador em modo demonstracao.
// Cada passo salva uma captura de tela inteira em PASTA_EVIDENCIAS/roteiro (fora do repositorio: Downloads/etapa4-capturas).
// Nada sai da maquina: o motor responde em demonstracao, a publicacao e local e o webhook nao e chamado.
// O agente criado aqui e arquivado no fim (nunca apagado).
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, criarAgenteRascunho, limparSobrasE2E, linkDeEntrada, observarHosts, PASTA_EVIDENCIAS, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'roteiro');
let passo = 0;

/** Grafia errada do Uppchannel (C maiusculo ou separado), montada em partes para a varredura de grafia nao acusar este arquivo. */
const GRAFIA_ERRADA = new RegExp(['Upp' + 'Channel', 'Upp [Cc]' + 'hannel'].join('|'));

/** Captura a tela inteira com numero sequencial e confere que nenhuma tela de erro apareceu nem o Uppchannel foi escrito errado. */
async function foto(page: Page, nome: string) {
  passo += 1;
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  await expect(page.getByText(GRAFIA_ERRADA)).toHaveCount(0);
  await page.screenshot({ path: join(PASTA, `${String(passo).padStart(2, '0')}-${nome}.png`), fullPage: true });
}

const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });

test.describe.configure({ mode: 'serial' });

test.describe('roteiro da etapa 4 (capturas)', () => {
  let api: ClienteApi;
  let agenteId: string | undefined;

  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
  });

  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    await limparSobrasE2E(api);
  });

  test('cliente: entrada assinada, agentes, editor, teste, publicacao, versoes e restauracao, bases, integracao, habilidades e guias', async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
    const hosts = observarHosts(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    await test.step('entrada pelo link assinado (cliente)', async () => {
      await page.goto(linkDeEntrada('alfa', { pessoaId: 'roteiro-cliente', pessoaNome: 'Pessoa do Roteiro' }));
      await expect(page).toHaveURL(/\/agentes$/);
      expect(page.url()).not.toContain('sig=');
      await aguardarCasca(page);
      await foto(page, 'cliente-entrada-lista-de-agentes');
    });

    const nome = `E2E roteiro ${sufixo()}`;
    await test.step('agente novo na lista', async () => {
      agenteId = (await criarAgenteRascunho(api, nome)).id;
      await page.reload();
      await aguardarCasca(page);
      await page.getByRole('searchbox', { name: 'Buscar agentes pelo nome' }).fill(nome);
      await expect(page.getByText(nome, { exact: true })).toBeVisible();
      await foto(page, 'cliente-lista-com-agente-novo');
    });

    await test.step('editor: etapas e habilidades, sem atalhos de Atividade e Conversas', async () => {
      await page.goto(`/agentes/${agenteId}`);
      await aguardarCasca(page);
      await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
      await foto(page, 'cliente-editor');
      await etapa(page, /IA e formatação/).click();
      // O modelo de formatacao e pre-preenchido pelo editor quando o provedor tem um recomendado; sem isso, escolhe o primeiro.
      const modelo = page.getByRole('combobox', { name: /Modelo de formatação/ });
      if ((await modelo.count()) && /Escolha o modelo/.test((await modelo.innerText()).trim())) {
        await modelo.click();
        await page.getByRole('option').first().click();
      }
      await foto(page, 'cliente-editor-ia-e-formatacao');
      await etapa(page, /Habilidades/).click();
      await expect(page.getByRole('heading', { level: 2, name: /^Habilidades/ })).toBeVisible();
      await foto(page, 'cliente-editor-habilidades');
      await page.getByRole('button', { name: 'Mais ações' }).click();
      await expect(page.getByRole('menuitem', { name: /Atividade/ })).toHaveCount(0);
      await expect(page.getByRole('menuitem', { name: /Conversas/ })).toHaveCount(0);
      await foto(page, 'cliente-editor-menu-mais-acoes');
      await page.keyboard.press('Escape');
    });

    await test.step('conversa de teste (motor em demonstracao)', async () => {
      const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
      await expect(publicar).toBeEnabled({ timeout: 15_000 });
      const testar = page.getByRole('button', { name: 'Testar', exact: true });
      if (await testar.count()) await testar.click();
      const chat = page.getByRole('region', { name: 'Chat de teste' });
      await chat.getByRole('textbox', { name: 'Mensagem para o agente' }).fill('Olá, qual é o horário de atendimento?');
      await chat.getByRole('button', { name: 'Enviar mensagem' }).click();
      const conversa = chat.getByRole('log', { name: 'Conversa de teste' });
      await expect.poll(async () => (await conversa.innerText()).replace('Olá, qual é o horário de atendimento?', '').trim().length, { timeout: 30_000 }).toBeGreaterThan(5);
      await expect(chat.getByText('O agente não conseguiu responder')).toHaveCount(0);
      await foto(page, 'cliente-conversa-de-teste');
    });

    await test.step('publicar (local)', async () => {
      await page.getByRole('button', { name: 'Publicar', exact: true }).click();
      const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
      await expect(modal).toBeVisible();
      const nota = modal.getByRole('textbox', { name: /Nota da publicação/ });
      // O modal pode remontar logo depois de abrir (avisos chegam depois): confere o valor e preenche de novo se sumiu.
      await expect(async () => {
        await nota.fill('Versao 1 publicada pelo roteiro da etapa 4.');
        await expect(nota).toHaveValue('Versao 1 publicada pelo roteiro da etapa 4.', { timeout: 1_000 });
      }).toPass({ timeout: 15_000 });
      const aviso = modal.getByRole('checkbox', { name: /Entendi que o consumo passa do limite/ });
      if (await aviso.count()) await aviso.check({ force: true });
      await foto(page, 'cliente-publicar-modal');
      await modal.getByRole('button', { name: /^Publicar/ }).click();
      await expect(modal).toBeHidden({ timeout: 30_000 });
      await expect(page.getByText('Publicado', { exact: true }).first()).toBeVisible();
      await foto(page, 'cliente-publicado');
    });

    await test.step('versoes e restauracao para o rascunho', async () => {
      // Muda o rascunho para a versao 1 poder ser restaurada (com alteracoes pendentes).
      await etapa(page, /Quem é/).click();
      // Com objetivos no catálogo, o texto curto (DEV-364) só aparece depois de escolher um.
      const opcoes = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio');
      if ((await opcoes.count()) > 0 && !(await opcoes.first().isChecked())) {
        const escolheu = page.waitForResponse((r) => r.url().includes(`/agents/${agenteId}/draft`) && r.request().method() === 'PATCH' && r.ok());
        await opcoes.first().check({ force: true });
        await escolheu;
      }
      const salvou = page.waitForResponse((r) => r.url().includes(`/agents/${agenteId}/draft`) && r.request().method() === 'PATCH' && r.ok());
      await page.getByRole('textbox', { name: /Detalhes do objetivo/ }).fill('Objetivo alterado depois da publicacao.');
      await salvou;
      await page.goto(`/agentes/${agenteId}/versoes`);
      await expect(page.getByRole('heading', { level: 1, name: 'Histórico de versões' })).toBeVisible();
      await expect(page.getByText('Versao 1 publicada pelo roteiro da etapa 4.')).toBeVisible();
      await foto(page, 'cliente-versoes');
      await page.getByRole('button', { name: 'Restaurar para o rascunho' }).first().click();
      const confirmar = page.getByRole('dialog').filter({ hasText: /Restaurar a versão 1|Substituir o rascunho/ });
      await expect(confirmar).toBeVisible();
      await foto(page, 'cliente-restaurar-confirmacao');
      await confirmar.getByRole('button', { name: /Restaurar para o rascunho|Substituir o rascunho/ }).click();
      // Com alteracoes pendentes, a API pede uma segunda confirmacao no mesmo modal.
      const substituir = page.getByRole('dialog', { name: 'Substituir o rascunho atual?' });
      await expect.poll(async () => (await substituir.isVisible()) || (await page.getByRole('dialog').count()) === 0, { timeout: 15_000 }).toBe(true);
      if (await substituir.isVisible()) {
        await foto(page, 'cliente-restaurar-substituir-rascunho');
        await substituir.getByRole('button', { name: 'Substituir o rascunho' }).click();
      }
      await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15_000 });
      await expect.poll(async () => (await api.get(`/agents/${agenteId}`)).corpo.config.objetivo.descricao).not.toBe('Objetivo alterado depois da publicacao.');
      await foto(page, 'cliente-restaurado');
    });

    for (const [rota, titulo, arquivo] of [
      ['/bases', /^Bases de conhecimento$/, 'cliente-bases'],
      ['/integracao', /^Integração$/, 'cliente-integracao'],
      ['/habilidades', /^Habilidades$/, 'cliente-habilidades'],
      ['/guias', /Guia/, 'cliente-guias'],
    ] as const) {
      await test.step(`tela ${rota}`, async () => {
        await page.goto(rota);
        await aguardarCasca(page);
        await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(titulo);
        await foto(page, arquivo);
      });
    }

    for (const h of hosts) expect(['localhost:3100', '127.0.0.1:3100'], `requisicao a host externo: ${h}`).toContain(h);
  });

  test('Upp: entrada assinada, empresas, perfis, habilidades, provedores globais, administradores e guias', async ({ page }) => {
    test.setTimeout(180_000);
    const hosts = observarHosts(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    await test.step('entrada pelo link assinado (Upp, MASTER)', async () => {
      await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
      await expect(page).toHaveURL(/\/upp\/empresas$/);
      expect(page.url()).not.toContain('sig=');
      await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
      await foto(page, 'upp-entrada-empresas');
    });

    await test.step('empresa: abas de acesso, webhooks e falhas (sem Conversas)', async () => {
      await page.goto(`/upp/empresas/${COMPANY.alfa}`);
      await aguardarCasca(page);
      const abas = page.getByRole('tablist', { name: 'Seções da empresa' });
      await expect(abas).toBeVisible();
      await expect(abas.getByRole('tab', { name: /Conversas/ })).toHaveCount(0);
      await foto(page, 'upp-empresa-acesso');
      for (const [aba, arquivo] of [[/webhooks/i, 'upp-empresa-webhooks'], [/Falhas/, 'upp-empresa-falhas']] as const) {
        const t = abas.getByRole('tab', { name: aba });
        if (await t.count()) {
          await t.click();
          await foto(page, arquivo);
        }
      }
    });

    for (const [rota, titulo, arquivo] of [
      ['/upp/perfis', /Perfis/, 'upp-perfis'],
      ['/habilidades', /^Habilidades/, 'upp-habilidades-catalogo-global'],
      ['/provedores', /Provedores/, 'upp-provedores-globais'],
      ['/upp/administradores', /^Administradores da Upp$/, 'upp-administradores'],
      ['/upp/guias', /Guia/, 'upp-guias'],
    ] as const) {
      await test.step(`tela ${rota}`, async () => {
        await page.goto(rota);
        await aguardarCasca(page);
        await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(titulo);
        await foto(page, arquivo);
      });
    }

    await test.step('menu da Upp: so Empresas, Perfis, Administradores e Guias', async () => {
      const barra = page.getByRole('complementary', { name: 'Menu principal' });
      for (const item of ['Empresas', 'Perfis', 'Administradores', 'Guias']) await expect(barra.getByRole('link', { name: item, exact: true })).toBeVisible();
      for (const item of ['Preços e cotação', 'Auditoria', 'Ambiente', 'Uso de IA']) await expect(barra.getByRole('link', { name: item, exact: true })).toHaveCount(0);
    });

    for (const h of hosts) expect(['localhost:3100', '127.0.0.1:3100'], `requisicao a host externo: ${h}`).toContain(h);
  });
});
