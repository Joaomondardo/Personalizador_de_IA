// Entrada no painel (pela tela /entrar, com link assinado de verdade), navegacao entre empresas (conta Upp) e permissoes.
import { expect, test } from './fixtures';
import { COMPANY, abrirLinkDeEntrada, entrarComo, linkDeEntrada } from './ajudantes';

test.describe('entrada no painel', () => {
  test('conta Upp entra pelo link assinado e cai nas empresas, sem deixar o link na barra de enderecos', async ({ page }) => {
    test.setTimeout(150_000);
    await abrirLinkDeEntrada(page, () => linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
    await expect(page).toHaveURL(/\/upp\/empresas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
    const barra = page.getByRole('complementary', { name: 'Menu principal' });
    await expect(barra.getByRole('link', { name: 'Empresas', exact: true })).toHaveAttribute('aria-current', 'page');
    for (const item of ['Perfis', 'Administradores', 'Guias']) {
      await expect(barra.getByRole('link', { name: item, exact: true })).toBeVisible();
    }
    // Cortados na v2 (docs/fundacao.md, etapa 4).
    for (const item of ['Preços e cotação', 'Auditoria', 'Ambiente', 'Uso de IA']) {
      await expect(barra.getByRole('link', { name: item, exact: true })).toHaveCount(0);
    }
    expect(page.url()).not.toContain('sig=');
  });

  test('conta de cliente entra pelo link assinado e cai nos agentes, com a navegacao do cliente', async ({ page }) => {
    test.setTimeout(150_000);
    await abrirLinkDeEntrada(page, () => linkDeEntrada('alfa'));
    await expect(page).toHaveURL(/\/agentes$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Agentes' })).toBeVisible();
    const barra = page.getByRole('complementary', { name: 'Menu principal' });
    for (const item of ['Agentes', 'Base de conhecimento', 'Integração', 'Guias']) {
      await expect(barra.getByRole('link', { name: item, exact: true })).toBeVisible();
    }
    // Habilidades saiu do menu do cliente (E4.6); a página segue pelo endereço direto (ux-cliente-leigo e qa-21-12).
    await expect(barra.getByRole('link', { name: 'Habilidades', exact: true })).toHaveCount(0);
    // Provedores sai do cliente na v2: o provedor e global, cuidado pela Upp.
    await expect(barra.getByRole('link', { name: 'Provedores', exact: true })).toHaveCount(0);
    await expect(barra.getByRole('link', { name: 'Empresas', exact: true })).toHaveCount(0);
    expect(page.url()).not.toContain('sig=');
  });

  test('link usado uma segunda vez, adulterado ou sem assinatura mostra a tela generica "Acesso indisponível"', async ({ browser }) => {
    test.setTimeout(240_000);
    let link = '';
    const primeiro = await browser.newContext();
    const p1 = await primeiro.newPage();
    await abrirLinkDeEntrada(p1, () => (link = linkDeEntrada('alfa')));
    await expect(p1).toHaveURL(/\/agentes$/);
    await primeiro.close();

    const segundo = await browser.newContext(); // sem sessao: o link ja foi usado
    const p2 = await segundo.newPage();
    expect(await abrirLinkDeEntrada(p2, () => link)).toBe(401);
    await expect(p2.getByRole('heading', { name: 'Acesso indisponível' })).toBeVisible();
    // Nunca diz o motivo (assinatura, validade, uso repetido).
    await expect(p2.getByText(/assinatura|nonce|expirou/i)).toHaveCount(0);

    expect(await abrirLinkDeEntrada(p2, () => linkDeEntrada('alfa').replace(/sig=[0-9a-f]+/, 'sig=' + '0'.repeat(64)))).toBe(401);
    await expect(p2.getByRole('heading', { name: 'Acesso indisponível' })).toBeVisible();

    // Sem assinatura: com ENTRADA_SEM_ASSINATURA desligada (padrao, e como estes testes rodam), a API recusa a conta cliente.
    expect(await abrirLinkDeEntrada(p2, () => `/entrar?company=${COMPANY.alfa}`)).toBe(401);
    await expect(p2.getByRole('heading', { name: 'Acesso indisponível' })).toBeVisible();

    await p2.goto('/entrar');
    await expect(p2.getByRole('heading', { name: 'Acesso indisponível' })).toBeVisible();
    await segundo.close();
  });

  test('limite de entradas (429): pede para aguardar, sem dizer que o link e invalido; as outras recusas continuam iguais', async ({ page }) => {
    // Texto aprovado pelo João em 21/12.
    const recusar = (status: number, codigo: string) => page.route(/\/api\/auth\/entrar$/, (rota) => rota.fulfill({ status, json: { codigo, mensagem: 'Recusado pelo teste.' } }));
    await recusar(429, 'MUITAS_REQUISICOES');
    await page.goto(linkDeEntrada('alfa'));
    await expect(page.getByRole('heading', { level: 1, name: 'Muitas entradas seguidas' })).toBeVisible();
    await expect(page.getByText('Aguarde um minuto e abra o painel de novo pelo Uppchannel.')).toBeVisible();
    await expect(page.getByText('Acesso indisponível')).toHaveCount(0);
    expect(page.url()).not.toMatch(/company=|sig=|nonce=/);
    // O aviso nao fica colado no titulo: esta tela nao tem o texto de apoio, que da o espaco nas outras.
    const titulo = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    const aviso = (await page.getByRole('status').filter({ hasText: 'Aguarde um minuto' }).boundingBox())!;
    expect(aviso.y - (titulo.y + titulo.height), 'espaco entre o titulo e o aviso').toBeGreaterThanOrEqual(16);

    await page.unroute(/\/api\/auth\/entrar$/);
    await recusar(401, 'ACESSO_INDISPONIVEL');
    await page.goto(linkDeEntrada('alfa'));
    await expect(page.getByRole('heading', { level: 1, name: 'Acesso indisponível' })).toBeVisible();
    await expect(page.getByText('Muitas entradas seguidas')).toHaveCount(0);
  });

  test('quem ja tem sessao e abre /entrar sem parametros vai direto ao painel; sair encerra a sessao', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.goto('/entrar');
    await expect(page).toHaveURL(/\/agentes$/);
    await page.getByRole('button', { name: /^Menu da conta de/ }).click();
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/saiu=1/);
    await expect(page.getByText('Você saiu do painel')).toBeVisible();
    await page.goto('/agentes');
    await expect(page.getByRole('heading', { name: 'Agentes' })).toHaveCount(0);
  });
});

test.describe('navegacao entre empresas (conta Upp)', () => {
  test('lista as empresas de demonstracao, abre cada uma e volta pela barra lateral', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/upp/empresas');
    await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
    const alfa = page.getByRole('link', { name: 'Demo Alfa Comércio' });
    const beta = page.getByRole('link', { name: 'Demo Beta Serviços' });
    await expect(alfa).toBeVisible();
    // A lista pode remontar logo depois de carregar e engolir o primeiro clique: repete ate a navegacao acontecer.
    await expect(async () => {
      await alfa.click();
      await expect(page).toHaveURL(new RegExp(`/upp/empresas/${COMPANY.alfa}$`), { timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Demo Alfa Comércio' })).toBeVisible();

    await page.getByRole('complementary', { name: 'Menu principal' }).getByRole('link', { name: 'Empresas', exact: true }).click();
    await expect(page).toHaveURL(/\/upp\/empresas$/);
    await expect(async () => {
      await beta.click();
      await expect(page).toHaveURL(new RegExp(`/upp/empresas/${COMPANY.beta}$`), { timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'Demo Beta Serviços' })).toBeVisible();
  });

  test('a conta Upp que abre uma tela de dado de cliente (/agentes) volta para as empresas', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/agentes');
    await expect(page).toHaveURL(/\/upp\/empresas$/);
  });
});

test.describe('permissoes', () => {
  for (const rota of ['/upp/empresas', '/upp/perfis', '/upp/administradores', '/upp/guias']) {
    test(`cliente nao acessa ${rota}: "Sem permissão" e nenhum dado da Upp na tela`, async ({ page, context }) => {
      await entrarComo(context, 'alfa');
      await page.goto(rota);
      await expect(page.getByText('Sem permissão', { exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Voltar para os agentes' })).toBeVisible();
      // Nem a navegacao da Upp nem a lista de empresas aparecem para a conta de cliente.
      await expect(page.getByRole('link', { name: 'Demo Beta Serviços' })).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toHaveCount(0);
    });
  }

  test('sem sessao, qualquer tela do painel cai em "Acesso indisponível" (sem login proprio)', async ({ page }) => {
    await page.goto('/agentes');
    await expect(page.getByRole('heading', { name: 'Acesso indisponível' })).toBeVisible();
    await page.goto('/upp/empresas');
    await expect(page.getByRole('heading', { name: 'Acesso indisponível' })).toBeVisible();
  });
});
