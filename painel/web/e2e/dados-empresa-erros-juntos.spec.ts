// QA de 19/12 (ajustes leves, item 1): quem errava em mais de um lugar na tela "Sobre a empresa" descobria um problema de cada vez
// (a API recusava no horário sem conferir os canais, e nos canais sem conferir o resto). Agora uma gravação só devolve todos os
// problemas, cada um no seu campo, e a tela mostra todos juntos.
// Cada execução cria uma empresa nova pela Upp. Os textos conferidos são os que a API e a tela já tinham.
import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComoEmpresa, sufixo, type ClienteApi } from './ajudantes';

const CNPJ_INVALIDO = 'CNPJ inválido. Confira os 14 caracteres e os dígitos verificadores.';
const EMAIL_INVALIDO = 'Confira o e-mail. Ex.: contato@empresa.com.br';
const FIM_ANTES = 'O fim vem antes do início.';
const TEXTO_LONGO = 'Use no máximo 120 caracteres.';
const AVISO_GERAL = 'Confira os campos destacados.';

const horario = (page: Page) => page.getByRole('region', { name: 'Horário de funcionamento' });

async function escolherHora(page: Page, gatilho: Locator, hora: string, minuto: string) {
  await gatilho.click();
  const painel = page.getByRole('dialog').filter({ has: page.getByRole('listbox', { name: 'Hora' }) });
  await painel.getByRole('listbox', { name: 'Hora' }).getByRole('option', { name: hora, exact: true }).click();
  await painel.getByRole('listbox', { name: 'Minuto' }).getByRole('option', { name: minuto, exact: true }).click();
  await painel.getByRole('button', { name: 'Pronto' }).click();
  await expect(gatilho).toHaveText(`${hora}:${minuto}`);
}

test.describe('Sobre a empresa: todos os problemas de uma vez (QA de 19/12)', () => {
  let gestor: ClienteApi;
  const empresa = { id: randomUUID(), nome: `E2E Erros juntos ${sufixo()}` };

  test.beforeAll(async () => {
    const upp = await clienteApi('upp');
    const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
    expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
    const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);
    gestor = await clienteApiDaEmpresa(empresa.id);
  });

  test('razão social longa demais, CNPJ inválido, e-mail inválido e horário com fim antes do início: uma gravação só mostra os quatro', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/empresa');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');

    await page.getByRole('textbox', { name: /^Razão social/ }).fill('x'.repeat(121));
    await page.getByRole('textbox', { name: /^CNPJ/ }).fill('11.222.333/0001-82');
    await page.getByRole('textbox', { name: /^E-mail/ }).fill('sem-arroba');
    await horario(page).getByRole('button', { name: 'Informar horário' }).click();
    await escolherHora(page, horario(page).getByRole('button', { name: /^Segunda-feira, período 1, fim:/ }), '07', '00');

    // Uma gravação só: a resposta traz os quatro problemas, cada um no seu campo.
    const gravacoes: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PATCH' && r.url().includes('/tenants/atual/empresa')) gravacoes.push(r.url());
    });
    const resposta = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/tenants/atual/empresa'));
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    const recusa = await resposta;
    expect(recusa.status()).toBe(400);
    const corpo = (await recusa.json()) as { erro?: { mensagem?: string; campos?: Array<{ campo: string; mensagem: string }> }; mensagem?: string; campos?: Array<{ campo: string; mensagem: string }> };
    const campos = corpo.erro?.campos ?? corpo.campos ?? [];
    expect(campos.map((c) => c.campo).sort(), JSON.stringify(corpo)).toEqual(['canais.email', 'cnpj', 'horario.dias.0.periodos.0.fim', 'razaoSocial']);

    // A tela mostra todos juntos, cada um no seu campo, e o aviso geral no topo do formulário.
    await expect(page.getByText(AVISO_GERAL, { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Razão social/ })).toHaveAccessibleDescription(new RegExp(TEXTO_LONGO.replace('.', '\\.')));
    await expect(page.getByRole('textbox', { name: /^CNPJ/ })).toHaveAccessibleDescription(new RegExp(CNPJ_INVALIDO.replaceAll('.', '\\.')));
    await expect(page.getByRole('textbox', { name: /^E-mail/ })).toHaveAccessibleDescription(new RegExp(EMAIL_INVALIDO.replaceAll('.', '\\.')));
    await expect(horario(page).getByText(FIM_ANTES)).toBeVisible();
    for (const texto of [TEXTO_LONGO, CNPJ_INVALIDO, EMAIL_INVALIDO]) await expect(page.getByText(texto, { exact: true })).toBeVisible();
    expect(gravacoes).toHaveLength(1);

    // Nada foi gravado: o rascunho continua vazio.
    const r = await gestor.get('/tenants/atual/empresa');
    expect(r.status).toBe(200);
    expect(r.corpo.rascunho.dados).toMatchObject({ razaoSocial: '', cnpj: '', horario: null, canais: null });

    // Corrigidos os quatro, a mesma tela grava de uma vez.
    await page.getByRole('textbox', { name: /^Razão social/ }).fill('Padaria Pão Quente Ltda');
    await page.getByRole('textbox', { name: /^CNPJ/ }).fill('11.222.333/0001-81');
    await page.getByRole('textbox', { name: /^E-mail/ }).fill('contato@empresa.com.br');
    await escolherHora(page, horario(page).getByRole('button', { name: /^Segunda-feira, período 1, fim:/ }), '18', '00');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    await expect(page.getByText(AVISO_GERAL, { exact: true })).toHaveCount(0);
    const depois = await gestor.get('/tenants/atual/empresa');
    expect(depois.corpo.rascunho.dados).toMatchObject({ razaoSocial: 'Padaria Pão Quente Ltda', cnpj: '11222333000181', canais: { email: 'contato@empresa.com.br' } });
  });
});
