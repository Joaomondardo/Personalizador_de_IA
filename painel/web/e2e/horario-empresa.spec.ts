// Frente H, item 1: horario de funcionamento na tela "Sobre a empresa". Sem texto livre: cada dia e Aberto ou Fechado, ate 2 periodos,
// seletor de hora em rolagem (24 h, de 15 em 15 minutos), "Copiar para outros dias" e aviso de fim antes do inicio. Opcional.
// Cada execucao cria uma empresa nova pela Upp. Os textos conferidos foram aprovados pelo João em 21/12 (textos.ts, TEXTOS_HORARIO): se mudarem, o teste acusa.
import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { join } from 'node:path';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComoEmpresa, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const foto = (page: Page, nome: string) => page.screenshot({ path: join(PASTA_EVIDENCIAS, 'horario-empresa', `${nome}.png`), fullPage: true });

const NAO_INFORMADO = 'Horário não informado. Se alguém perguntar, o agente diz que não tem essa informação.';
const FIM_ANTES = 'O fim vem antes do início.';

const secao = (page: Page) => page.getByRole('region', { name: 'Horário de funcionamento' });
const dia = (page: Page, i: number) => secao(page).locator(`li[data-dia="${i}"]`);
const seletor = (page: Page, nome: string, periodo: number, parte: 'início' | 'fim') => secao(page).getByRole('button', { name: new RegExp(`^${nome}, período ${periodo}, ${parte}:`) });

/** Abre o seletor, escolhe hora e minuto clicando nas opcoes da rolagem e fecha em "Pronto". */
async function escolherHora(page: Page, gatilho: Locator, hora: string, minuto: string) {
  await gatilho.click();
  const painel = page.getByRole('dialog').filter({ has: page.getByRole('listbox', { name: 'Hora' }) });
  await expect(painel).toBeVisible();
  const colunaHora = painel.getByRole('listbox', { name: 'Hora' });
  await colunaHora.getByRole('option', { name: hora, exact: true }).click();
  // A coluna da hora rola suave até a opção escolhida e, quando para, grava a opção do meio. Escolher o minuto antes de ela parar
  // fazia o minuto voltar ao anterior (falhava às vezes, também no main): espera a rolagem parar.
  let antes = -1;
  await expect.poll(async () => {
    const agora = await colunaHora.evaluate((el) => el.scrollTop);
    const parada = agora === antes;
    antes = agora;
    return parada;
  }, { intervals: [250] }).toBe(true);
  await page.waitForTimeout(200); // o seletor grava a opção do meio 140 ms depois da última rolagem
  await painel.getByRole('listbox', { name: 'Minuto' }).getByRole('option', { name: minuto, exact: true }).click();
  await painel.getByRole('button', { name: 'Pronto' }).click();
  await expect(painel).toHaveCount(0);
  await expect(gatilho).toHaveText(`${hora}:${minuto}`);
}

async function abrirTela(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/empresa');
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');
  await expect(secao(page)).toBeVisible();
}

async function horarioNaApi(api: ClienteApi) {
  const r = await api.get('/tenants/atual/empresa');
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return (r.corpo as { rascunho: { dados: { horario: unknown } } }).rascunho.dados.horario;
}

test.describe.configure({ mode: 'serial' });

test.describe('Frente H: horário de funcionamento da empresa', () => {
  let gestor: ClienteApi;
  const empresa = { id: randomUUID(), nome: `E2E Horario ${sufixo()}` };

  test.beforeAll(async () => {
    const upp = await clienteApi('upp');
    const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
    expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
    const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);
    gestor = await clienteApiDaEmpresa(empresa.id);
  });

  test('vazio, informar, seletor em rolagem, aviso de fim antes do início, segundo período, copiar para outros dias e salvar', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTela(page);

    // Opcional: sem horario, so o aviso e o botao.
    await expect(secao(page).getByText(NAO_INFORMADO)).toBeVisible();
    await secao(page).getByRole('button', { name: 'Informar horário' }).click();
    for (let i = 0; i < 5; i += 1) await expect(dia(page, i).getByRole('button', { name: 'Aberto', exact: true })).toHaveAttribute('aria-pressed', 'true');
    for (const i of [5, 6]) await expect(dia(page, i).getByRole('button', { name: 'Fechado', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(seletor(page, 'Segunda-feira', 1, 'início')).toHaveText('08:00');
    await expect(seletor(page, 'Segunda-feira', 1, 'fim')).toHaveText('18:00');

    // Seletor: 24 h e 15 em 15 minutos, sem AM/PM.
    await seletor(page, 'Segunda-feira', 1, 'início').click();
    const painel = page.getByRole('dialog').filter({ has: page.getByRole('listbox', { name: 'Hora' }) });
    await expect(painel.getByRole('listbox', { name: 'Hora' }).getByRole('option')).toHaveCount(24);
    await expect(painel.getByRole('listbox', { name: 'Minuto' }).getByRole('option')).toHaveText(['00', '15', '30', '45']);
    await expect(painel.getByText(/AM|PM/)).toHaveCount(0);
    await foto(page, '01-seletor-aberto');
    // Teclado: seta para baixo na coluna da hora (que recebe o foco) passa para 09; Escape fecha e volta o foco ao botao.
    await expect(painel.getByRole('listbox', { name: 'Hora' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(seletor(page, 'Segunda-feira', 1, 'início')).toHaveText('09:00');
    await page.keyboard.press('Escape');
    await expect(painel).toHaveCount(0);
    await expect(seletor(page, 'Segunda-feira', 1, 'início')).toBeFocused();

    // O fim aceita 24:00 e, com hora 24, so o minuto 00.
    await seletor(page, 'Segunda-feira', 1, 'fim').click();
    await expect(painel.getByRole('listbox', { name: 'Hora' }).getByRole('option')).toHaveCount(25);
    await painel.getByRole('listbox', { name: 'Hora' }).getByRole('option', { name: '24', exact: true }).click();
    await expect(painel.getByRole('listbox', { name: 'Minuto' }).getByRole('option', { name: '30', exact: true })).toHaveAttribute('aria-disabled', 'true');
    await painel.getByRole('button', { name: 'Pronto' }).click();
    await expect(seletor(page, 'Segunda-feira', 1, 'fim')).toHaveText('24:00');

    // Fim antes do inicio: aviso no periodo.
    await escolherHora(page, seletor(page, 'Segunda-feira', 1, 'fim'), '07', '45');
    await expect(dia(page, 0).getByText(FIM_ANTES)).toBeVisible();
    await expect(seletor(page, 'Segunda-feira', 1, 'fim')).toHaveAttribute('aria-invalid', 'true');
    await escolherHora(page, seletor(page, 'Segunda-feira', 1, 'fim'), '12', '00');
    await expect(dia(page, 0).getByText(FIM_ANTES)).toHaveCount(0);

    // Segundo periodo (no maximo 2).
    await dia(page, 0).getByRole('button', { name: 'Adicionar período: Segunda-feira' }).click();
    await escolherHora(page, seletor(page, 'Segunda-feira', 2, 'início'), '13', '30');
    await escolherHora(page, seletor(page, 'Segunda-feira', 2, 'fim'), '18', '00');
    await expect(dia(page, 0).getByRole('button', { name: /^Adicionar período/ })).toHaveCount(0);

    // Copiar a segunda para terca e sabado.
    await dia(page, 0).getByRole('button', { name: 'Copiar o horário de Segunda-feira para outros dias' }).click();
    const modal = page.getByRole('dialog', { name: 'Copiar o horário de Segunda-feira' });
    await modal.getByRole('button', { name: 'Copiar', exact: true }).click();
    await expect(modal.getByText('Escolha ao menos um dia.')).toBeVisible();
    await modal.getByRole('checkbox', { name: 'Terça-feira', exact: true }).check({ force: true });
    await modal.getByRole('checkbox', { name: 'Sábado', exact: true }).check({ force: true });
    await modal.getByRole('button', { name: 'Copiar', exact: true }).click();
    await expect(modal).toHaveCount(0);
    for (const nome of ['Terça-feira', 'Sábado']) {
      await expect(seletor(page, nome, 1, 'início')).toHaveText('09:00');
      await expect(seletor(page, nome, 2, 'fim')).toHaveText('18:00');
    }
    // Quarta ficou como estava.
    await expect(seletor(page, 'Quarta-feira', 1, 'início')).toHaveText('08:00');
    await expect(seletor(page, 'Quarta-feira', 2, 'início')).toHaveCount(0);

    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    await foto(page, '02-horario-salvo');
    const dois = { aberto: true, periodos: [{ inicio: '09:00', fim: '12:00' }, { inicio: '13:30', fim: '18:00' }] };
    const util = { aberto: true, periodos: [{ inicio: '08:00', fim: '18:00' }] };
    const fechado = { aberto: false, periodos: [] };
    expect(await horarioNaApi(gestor)).toEqual({ dias: [dois, dois, util, util, util, dois, fechado] });

    // Recarregar mostra o que foi salvo.
    await page.reload();
    await aguardarCasca(page);
    await expect(seletor(page, 'Sábado', 2, 'início')).toHaveText('13:30');
    await expect(dia(page, 6).getByRole('button', { name: 'Fechado', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('fim antes do início salvo assim: a API recusa e nada muda', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTela(page);
    const antes = await horarioNaApi(gestor);
    await escolherHora(page, seletor(page, 'Quarta-feira', 1, 'fim'), '07', '00');
    await expect(dia(page, 2).getByText(FIM_ANTES)).toBeVisible();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Confira o horário de funcionamento.')).toBeVisible();
    expect(await horarioNaApi(gestor)).toEqual(antes);
  });

  test('fechar um dia, publicar e ver o horário na versão; remover o horário volta a "não informado"', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTela(page);
    await dia(page, 4).getByRole('button', { name: 'Fechado', exact: true }).click();
    await expect(seletor(page, 'Sexta-feira', 1, 'início')).toHaveCount(0);
    for (const [rotulo, valor] of [['Razão social', 'E2E Horário Ltda'], ['Nome fantasia', `Horário ${sufixo()}`], ['CNPJ', '11222333000181']] as const) {
      await page.getByLabel(rotulo, { exact: false }).fill(valor);
    }
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const publicar = page.getByRole('dialog', { name: 'Publicar os dados da empresa?' });
    await publicar.getByLabel('Nota da publicação').fill('Com horário');
    await publicar.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(publicar).toHaveCount(0);

    await page.getByRole('button', { name: 'Ver', exact: true }).first().click();
    const gaveta = page.getByRole('dialog', { name: 'Versão 1' });
    await expect(gaveta.getByText('Segunda-feira: 09:00 às 12:00 e 13:30 às 18:00')).toBeVisible();
    await expect(gaveta.getByText('Sexta-feira: Fechado')).toBeVisible();
    await page.keyboard.press('Escape');

    await secao(page).getByRole('button', { name: 'Remover horário' }).click();
    await expect(secao(page).getByText(NAO_INFORMADO)).toBeVisible();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    expect(await horarioNaApi(gestor)).toBeNull();
  });
});
