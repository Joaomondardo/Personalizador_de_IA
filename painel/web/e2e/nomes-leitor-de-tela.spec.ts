// QA de 19/12 (ajustes leves, item 3): no QA, os interruptores da etapa Regras e as opções do seletor de hora apareceram "sem nome"
// para leitor de tela. O código já dava o nome (aria-labelledby no Alternador, aria-label no SeletorHora e o texto de cada opção):
// estes testes conferem o nome acessível de verdade, como o navegador o calcula, e ficam de guarda.
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, clienteApiDaEmpresa, criarAgenteRascunho, entrarComo, entrarComoEmpresa, irParaEtapa, limparSobrasE2E, sufixo, type ClienteApi } from './ajudantes';
import { ETAPAS } from '../src/app/(app)/agentes/[id]/_editor/vocabulario';

const cartaoDaEtapa = (page: Page) => page.locator('section[aria-labelledby="titulo-etapa"]');
/** Título (h2) de cada etapa pelo nome curto da lista de etapas. Sai do próprio editor: etapa nova entra na conferência sem mexer aqui. */
const TITULO_DA_ETAPA: Record<string, string> = Object.fromEntries(ETAPAS.map((e) => [e.curto, e.titulo]));

test.describe('nomes para leitor de tela (QA de 19/12)', () => {
  test.describe('editor do agente', () => {
    let api: ClienteApi;
    const criados: string[] = [];

    test.beforeAll(async () => {
      api = await clienteApi('alfa');
      await limparSobrasE2E(api);
    });

    test.afterEach(async () => {
      for (const id of criados.splice(0)) await arquivarAgente(api, id);
    });

    test('etapa Regras: cada interruptor tem como nome o texto da regra', async ({ page, context }) => {
      await entrarComo(context, 'alfa');
      test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
      const agente = await criarAgenteRascunho(api, `E2E nomes ${sufixo()}`);
      criados.push(agente.id);
      const detalhe = await api.get(`/agents/${agente.id}`);
      const regras = (detalhe.corpo.catalogoConduta ?? []) as Array<{ id: string; texto: string }>;
      expect(regras.length, 'o agente de teste precisa ter regras de conduta no catálogo').toBeGreaterThan(0);

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/agentes/${agente.id}`);
      await aguardarCasca(page);
      await irParaEtapa(page, 'Regras');

      const interruptores = cartaoDaEtapa(page).getByRole('switch');
      await expect(interruptores).toHaveCount(regras.length);
      for (const [i, regra] of regras.entries()) {
        // O nome é só o texto da regra (a descrição, quando há, vai pelo aria-describedby).
        await expect(interruptores.nth(i)).toHaveAccessibleName(regra.texto);
        await expect(cartaoDaEtapa(page).getByRole('switch', { name: regra.texto, exact: true })).toHaveCount(1);
      }
    });

    test('nenhum interruptor do editor fica sem nome, em nenhuma etapa', async ({ page, context }) => {
      await entrarComo(context, 'alfa');
      test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
      const agente = await criarAgenteRascunho(api, `E2E nomes ${sufixo()}`);
      criados.push(agente.id);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/agentes/${agente.id}`);
      await aguardarCasca(page);

      // Passa por todas as etapas, na ordem da esteira, e confere cada interruptor que aparecer.
      let conferidos = 0;
      const nomesCurtos = page.getByRole('navigation', { name: 'Etapas do agente' }).locator('.u-editor__etapa-nome');
      await expect(nomesCurtos.first()).toBeVisible();
      const curtos = await nomesCurtos.allTextContents();
      expect(curtos.length).toBeGreaterThan(3);
      for (const curto of curtos) {
        const titulo = TITULO_DA_ETAPA[curto.trim()];
        expect(titulo, `etapa sem título conhecido: "${curto}"`).toBeTruthy();
        await irParaEtapa(page, titulo);
        for (const interruptor of await cartaoDaEtapa(page).getByRole('switch').all()) {
          await expect(interruptor, `interruptor da etapa "${titulo}"`).toHaveAccessibleName(/\S/);
          conferidos += 1;
        }
      }
      expect(conferidos, 'o editor de teste tem interruptores para conferir').toBeGreaterThan(0);
    });
  });

  test.describe('Sobre a empresa', () => {
    const empresa = { id: randomUUID(), nome: `E2E Nomes ${sufixo()}` };

    test.beforeAll(async () => {
      const upp = await clienteApi('upp');
      const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
      expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
      const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
      expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);
      await clienteApiDaEmpresa(empresa.id);
    });

    test('seletor de hora: o botão, a caixa, as duas listas e cada opção têm nome', async ({ page, context }) => {
      await entrarComoEmpresa(context, empresa.id);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/empresa');
      await aguardarCasca(page);
      const secao = page.getByRole('region', { name: 'Horário de funcionamento' });
      await secao.getByRole('button', { name: 'Informar horário' }).click();

      const gatilho = secao.getByRole('button', { name: 'Segunda-feira, período 1, início: 08:00', exact: true });
      await expect(gatilho).toHaveAccessibleName('Segunda-feira, período 1, início: 08:00');
      await gatilho.click();

      const caixa = page.getByRole('dialog', { name: 'Segunda-feira, período 1, início', exact: true });
      await expect(caixa).toBeVisible();
      const horas = caixa.getByRole('listbox', { name: 'Hora', exact: true });
      const minutos = caixa.getByRole('listbox', { name: 'Minuto', exact: true });
      await expect(horas).toHaveAccessibleName('Hora');
      await expect(minutos).toHaveAccessibleName('Minuto');

      const nomesDasHoras = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
      await expect(horas.getByRole('option')).toHaveCount(24);
      for (const [i, nome] of nomesDasHoras.entries()) await expect(horas.getByRole('option').nth(i)).toHaveAccessibleName(nome);
      const nomesDosMinutos = ['00', '15', '30', '45'];
      await expect(minutos.getByRole('option')).toHaveCount(4);
      for (const [i, nome] of nomesDosMinutos.entries()) await expect(minutos.getByRole('option').nth(i)).toHaveAccessibleName(nome);
      // A opção escolhida é anunciada como selecionada.
      await expect(horas.getByRole('option', { name: '08', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(caixa.getByRole('button', { name: 'Pronto', exact: true })).toBeVisible();
    });
  });
});
