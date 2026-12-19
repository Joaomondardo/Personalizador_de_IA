// Listas de modelos do editor (objetivo e comportamento): à vista com o campo vazio; recolhidas atrás de um botão quando o campo já
// chega com texto ou logo depois de aplicar um modelo. Digitar não recolhe.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, limparSobrasE2E, PASTA_EVIDENCIAS, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'listas-recolhidas');
const CONTROLE = 'Trocar por um modelo pronto';
const CASOS = [
  { nome: 'objetivo', etapa: /Identidade/, campo: 'Objetivo do agente', chave: 'objetivo', lista: /Sugestões de objetivo/, modelo: 'Captar leads', outroModelo: 'Suporte técnico' },
  { nome: 'comportamento', etapa: /Comportamento/, campo: 'Comportamento do agente', chave: 'comportamento', lista: /Quer um ponto de partida/, modelo: 'Recepcionista', outroModelo: 'RH' },
] as const;

const etapa = (page: Page, nome: RegExp) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  mkdirSync(PASTA, { recursive: true });
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
});

test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
});

for (const c of CASOS) {
  test.describe(c.nome, () => {
    const campo = (page: Page) => page.getByRole('textbox', { name: c.campo });
    const lista = (page: Page) => page.getByRole('group', { name: c.lista });
    const controle = (page: Page) => page.getByRole('button', { name: CONTROLE });
    const gravado = async (id: string) => ((await api.get(`/agents/${id}`)).corpo.config[c.chave]?.descricao ?? '') as string;

    /** O perfil pode trazer um texto padrão: o teste grava o valor de partida pela API, para não depender dele. */
    async function abrir(page: Page, texto: string): Promise<string> {
      const { id } = await criarAgenteRascunho(api, `E2E lista ${sufixo()}`);
      criados.push(id);
      const { revisaoRascunho } = (await api.get(`/agents/${id}`)).corpo;
      expect((await api.patch(`/agents/${id}/draft`, { patch: { [`${c.chave}.descricao`]: texto }, revisaoBase: revisaoRascunho })).status).toBe(200);
      await page.setViewportSize({ width: 1440, height: 1300 });
      await page.goto(`/agentes/${id}`);
      await aguardarCasca(page);
      await etapa(page, c.etapa).click();
      await expect(campo(page)).toHaveValue(texto);
      return id;
    }

    test('campo vazio mostra a lista; escolher aplica sem perguntar e recolhe', async ({ page }) => {
      const id = await abrir(page, '');
      await expect(lista(page)).toBeVisible();
      await expect(controle(page)).toHaveCount(0);
      await page.screenshot({ path: join(PASTA, `${c.nome}-vazio.png`) });

      await lista(page).getByRole('button', { name: c.modelo, exact: true }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(campo(page)).not.toHaveValue('');
      await expect(lista(page)).toHaveCount(0);
      await expect(controle(page)).toHaveAttribute('aria-expanded', 'false');
      // O botão clicado sumiu com a lista: o foco não pode se perder.
      await expect(controle(page)).toBeFocused();
      await expect.poll(() => gravado(id)).toBe(await campo(page).inputValue());
    });

    test('digitar no campo vazio não recolhe a lista nem mexe no campo; ao voltar à etapa ela vem recolhida', async ({ page }) => {
      const id = await abrir(page, '');
      await campo(page).click();
      const antes = (await campo(page).boundingBox())!.y;
      await page.keyboard.type('Ajudar o cliente');
      await expect(campo(page)).toHaveValue('Ajudar o cliente');
      await expect(campo(page)).toBeFocused();
      await expect(lista(page)).toBeVisible();
      await expect(controle(page)).toHaveCount(0);
      expect((await campo(page).boundingBox())!.y, 'o campo não pode mudar de lugar enquanto a pessoa digita').toBe(antes);
      // Com o texto digitado, escolher um modelo continua pedindo a confirmação.
      await lista(page).getByRole('button', { name: c.modelo, exact: true }).click();
      const dialogo = page.getByRole('dialog', { name: 'Substituir o texto atual?' });
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await expect(lista(page)).toBeVisible();
      await expect.poll(() => gravado(id)).toBe('Ajudar o cliente');

      await etapa(page, /Tom/).click();
      await etapa(page, c.etapa).click();
      await expect(campo(page)).toHaveValue('Ajudar o cliente');
      await expect(lista(page)).toHaveCount(0);
      await expect(controle(page)).toHaveAttribute('aria-expanded', 'false');
      // Apagar tudo traz a lista de volta.
      await campo(page).fill('');
      await expect(lista(page)).toBeVisible();
      await expect(controle(page)).toHaveCount(0);
    });

    test('campo com texto mostra só o controle, também ao trocar de etapa e ao recarregar', async ({ page }) => {
      const texto = 'Texto escrito pelo cliente.';
      await abrir(page, texto);
      const recolhida = async () => {
        await expect(campo(page)).toHaveValue(texto);
        await expect(controle(page)).toHaveAttribute('aria-expanded', 'false');
        await expect(lista(page)).toHaveCount(0);
      };
      await recolhida();
      await page.screenshot({ path: join(PASTA, `${c.nome}-com-texto.png`) });

      // Pelo teclado: Enter abre, Espaço fecha.
      await controle(page).focus();
      await page.keyboard.press('Enter');
      await expect(controle(page)).toHaveAttribute('aria-expanded', 'true');
      await expect(lista(page)).toBeVisible();
      await page.screenshot({ path: join(PASTA, `${c.nome}-aberta.png`) });
      await page.keyboard.press('Space');
      await recolhida();

      await controle(page).click();
      await expect(lista(page)).toBeVisible();
      await etapa(page, /Tom/).click();
      await etapa(page, c.etapa).click();
      await recolhida();

      await controle(page).click();
      await expect(lista(page)).toBeVisible();
      await page.reload();
      await aguardarCasca(page);
      await etapa(page, c.etapa).click();
      await recolhida();
    });

    test('escolher um modelo com texto no campo pede a confirmação', async ({ page }) => {
      const texto = 'Texto escrito pelo cliente.';
      const id = await abrir(page, texto);
      const dialogo = page.getByRole('dialog', { name: 'Substituir o texto atual?' });
      await controle(page).click();
      await lista(page).getByRole('button', { name: c.outroModelo, exact: true }).click();
      await expect(dialogo).toBeVisible();
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await expect(dialogo).toHaveCount(0);
      await expect(campo(page)).toHaveValue(texto);
      await expect(lista(page)).toBeVisible();

      await lista(page).getByRole('button', { name: c.outroModelo, exact: true }).click();
      await dialogo.getByRole('button', { name: 'Substituir texto' }).click();
      await expect(dialogo).toHaveCount(0);
      await expect(campo(page)).not.toHaveValue(texto);
      await expect(lista(page)).toHaveCount(0);
      await expect(controle(page)).toBeFocused();
      await expect.poll(() => gravado(id)).toBe(await campo(page).inputValue());
    });
  });
}
