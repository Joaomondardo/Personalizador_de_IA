// Frente H, item 2: canais de contato na tela "Sobre a empresa". Todos opcionais, cada um no seu campo; telefone e WhatsApp com mascara;
// e-mail, site e links conferidos pela API (erro no proprio campo); endereco em partes; outras redes (nome e link).
// Os textos conferidos foram aprovados pelo João em 21/12 (textos.ts, TEXTOS_CANAIS).
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComoEmpresa, sufixo, type ClienteApi } from './ajudantes';

const secao = (page: Page) => page.getByRole('region', { name: 'Canais de contato' });
const campo = (page: Page, rotulo: string) => secao(page).getByRole('textbox', { name: new RegExp(`^${rotulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\(opcional\\))?$`) });

async function abrirTela(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/empresa');
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');
  await expect(secao(page)).toBeVisible();
}

async function canaisNaApi(api: ClienteApi) {
  const r = await api.get('/tenants/atual/empresa');
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return (r.corpo as { rascunho: { dados: { canais: unknown } } }).rascunho.dados.canais;
}

test.describe.configure({ mode: 'serial' });

test.describe('Frente H: canais de contato da empresa', () => {
  let gestor: ClienteApi;
  const empresa = { id: randomUUID(), nome: `E2E Canais ${sufixo()}` };

  test.beforeAll(async () => {
    const upp = await clienteApi('upp');
    const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
    expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
    const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);
    gestor = await clienteApiDaEmpresa(empresa.id);
  });

  test('vazio; máscaras; erro no próprio campo; salvar normaliza; outras redes', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTela(page);
    expect(await canaisNaApi(gestor)).toBeNull();
    for (const rotulo of ['Telefone', 'WhatsApp', 'E-mail', 'Site', 'Rua', 'CEP', 'Instagram']) await expect(campo(page, rotulo)).toHaveValue('');

    // Mascara enquanto digita.
    await campo(page, 'WhatsApp').fill('11988887777');
    await expect(campo(page, 'WhatsApp')).toHaveValue('(11) 98888-7777');
    await campo(page, 'Telefone').fill('1133334444');
    await expect(campo(page, 'Telefone')).toHaveValue('(11) 3333-4444');
    await campo(page, 'CEP').fill('13010000');
    await expect(campo(page, 'CEP')).toHaveValue('13010-000');
    await campo(page, 'UF').fill('sp');
    await expect(campo(page, 'UF')).toHaveValue('SP');
    await campo(page, 'Cidade').fill('Campinas');
    await campo(page, 'Rua').fill('Rua das Flores');
    await campo(page, 'Número').fill('123');

    // E-mail errado: a API recusa no proprio campo e nada e gravado.
    await campo(page, 'E-mail').fill('vendas@empresa');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(secao(page).getByText('Confira o e-mail. Ex.: contato@empresa.com.br')).toBeVisible();
    expect(await canaisNaApi(gestor)).toBeNull();

    await campo(page, 'E-mail').fill('Vendas@Empresa.com.br');
    await campo(page, 'Site').fill('www.empresa.com.br');
    await campo(page, 'Instagram').fill('instagram.com/empresa');
    await secao(page).getByRole('button', { name: 'Adicionar outra rede' }).click();
    await campo(page, 'Outra rede 1: nome').fill('YouTube');
    await campo(page, 'Outra rede 1: link').fill('youtube.com/@empresa');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    expect(await canaisNaApi(gestor)).toEqual({
      telefone: '1133334444',
      whatsapp: '11988887777',
      email: 'vendas@empresa.com.br',
      site: 'https://www.empresa.com.br',
      endereco: { rua: 'Rua das Flores', numero: '123', complemento: '', bairro: '', cidade: 'Campinas', uf: 'SP', cep: '13010000' },
      instagram: 'https://www.instagram.com/empresa',
      facebook: '',
      tiktok: '',
      linkedin: '',
      outras: [{ nome: 'YouTube', link: 'https://youtube.com/@empresa' }],
    });
    // A tela mostra o que ficou gravado (com mascara).
    await expect(campo(page, 'WhatsApp')).toHaveValue('(11) 98888-7777');
    await expect(campo(page, 'Site')).toHaveValue('https://www.empresa.com.br');
  });

  test('outra rede sem link é recusada; limpar tudo volta a "sem canais"', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTela(page);
    await campo(page, 'Outra rede 1: link').fill('');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(secao(page).getByText('Informe o nome e o link da rede.')).toBeVisible();

    await secao(page).getByRole('button', { name: 'Remover a outra rede 1' }).click();
    for (const rotulo of ['Telefone', 'WhatsApp', 'E-mail', 'Site', 'Rua', 'Número', 'Cidade', 'UF', 'CEP', 'Instagram']) await campo(page, rotulo).fill('');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    expect(await canaisNaApi(gestor)).toBeNull();
  });

  test('Instagram (QA 19/12): aceita @perfil, perfil e links; normaliza ao sair do campo; perfil inválido mostra o erro próprio', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTela(page);
    const instagram = campo(page, 'Instagram');
    for (const digitado of ['@boaobra', 'boaobra', 'instagram.com/boaobra', 'https://www.instagram.com/boaobra/']) {
      await instagram.fill(digitado);
      await instagram.blur();
      await expect(instagram).toHaveValue('https://www.instagram.com/boaobra');
    }
    // Texto aprovado pelo João em 21/12: erro próprio do Instagram.
    const erro = secao(page).getByText('Confira o perfil. Ex.: @boaobra ou instagram.com/boaobra');
    await instagram.fill('boa obra');
    await instagram.blur();
    await expect(erro).toBeVisible();
    await instagram.fill('@boaobra');
    await instagram.blur();
    await expect(erro).toBeHidden();
    await instagram.fill('@boaobra');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    expect((await canaisNaApi(gestor) as { instagram: string }).instagram).toBe('https://www.instagram.com/boaobra');
    // Fecha o aviso deste salvamento: o próximo tem o mesmo texto, e o antigo não pode valer por ele.
    await page.getByRole('button', { name: 'Fechar notificação' }).click();
    await expect(page.getByText('Alterações salvas.')).toHaveCount(0);
    await instagram.fill('');
    await instagram.blur();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
  });
});
