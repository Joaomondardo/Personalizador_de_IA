// EMP-6 (DEV-364): tela "Sobre a empresa" do cliente e aba "Dados da empresa" da Upp, sobre as rotas do EMP-3 e do HIS-3.
// Estados: vazio, rascunho, publicado e leitor; descartar; restaurar; aviso de dados mudados (dois gestores); tela da Upp.
// Cada execucao cria uma empresa nova pela Upp (o estado "vazio" so existe antes da 1a publicacao, e versoes nao se apagam).
// Cada passo salva uma captura em PASTA_EVIDENCIAS/dados-empresa (fora do repositorio). Nada sai da maquina.
// Os textos conferidos aqui sao os dos rascunhos (docs/rascunhos/textos-para-aprovacao-upp.md, parte 1, secoes 6 e 7, e parte 2,
// secao 7.2), copiados ao pe da letra: se a tela trocar uma palavra, o teste acusa.
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, clienteApiDaEmpresa, entrarComo, entrarComoEmpresa, PASTA_EVIDENCIAS, sufixo, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'dados-empresa');
let passo = 0;

/** Grafia errada do Uppchannel, montada em partes para a varredura de grafia nao acusar este arquivo. */
const GRAFIA_ERRADA = new RegExp(['Upp' + 'Channel', 'Upp [Cc]' + 'hannel'].join('|'));

/** `alvo`: o que a captura precisa mostrar (a tela rola por dentro da casca, e o clique em Salvar ou Publicar deixa o topo fora). */
async function foto(page: Page, nome: string, alvo?: Locator) {
  passo += 1;
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  await expect(page.getByText(GRAFIA_ERRADA)).toHaveCount(0);
  if (alvo) await alvo.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(PASTA, `${String(passo).padStart(2, '0')}-${nome}.png`), fullPage: true });
}

// Textos dos rascunhos (aguardando aprovacao da Upp) e o texto ja aprovado da pendencia de publicacao do agente.
const APROVADO_PUBLIQUE_ANTES = 'Publique os dados da empresa antes de publicar o agente.';
const R1_6_TITULO = 'Publicar os dados da empresa?';
const R1_6_TEXTO = 'Ao publicar, as mudanças valem para todos os agentes a partir de agora.';
const R1_7_TEXTO = 'Os dados da empresa têm alterações não publicadas. Os agentes ainda usam os dados publicados antes.';
const R2_72_VAZIO_TITULO = 'Nenhuma versão publicada ainda';
const R2_72_VAZIO_TEXTO = 'Quando você publicar os dados da empresa, a primeira versão aparece aqui.';
const R2_72_RESTAURAR_TITULO = (n: number) => `Restaurar a versão ${n} dos dados da empresa?`;
const R2_72_RESTAURAR_TEXTO = 'Os dados desta versão vão para o rascunho da empresa. Isso não publica nada: os agentes continuam usando os dados publicados até você publicar de novo.';
const R2_72_SUBSTITUIR_TITULO = 'Substituir o rascunho atual?';
const R2_72_SUBSTITUIR_TEXTO = (n: number) => `Os dados da empresa têm alterações que ainda não foram publicadas. Elas serão substituídas pela versão ${n} e não poderão ser recuperadas por aqui.`;
// Textos que ja existem no sistema (API do EMP-3 e telas atuais).
const DADOS_MUDARAM = 'Os dados da empresa foram alterados por outra pessoa. Atualize a tela para ver a versão mais recente.';
const LEITOR_NAO_EDITA = 'Seu perfil não pode editar os dados da empresa.';

const CNPJ_VALIDO = '11222333000181';
const CNPJ_VALIDO_FORMATADO = '11.222.333/0001-81';

const campo = (page: Page, rotulo: string) => page.getByLabel(rotulo, { exact: false });
const situacao = (page: Page) => page.locator('.u-empresa__situacao');
const historico = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Histórico de versões' }) });
const itemVersao = (page: Page, n: number) => historico(page).getByRole('listitem').filter({ has: page.getByText(`Versão ${n}`, { exact: true }) });

async function abrirTelaCliente(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/empresa');
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');
  await expect(campo(page, 'Razão social')).toBeVisible();
}

async function rascunhoNaApi(api: ClienteApi) {
  const r = await api.get('/tenants/atual/empresa');
  expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  return r.corpo as { rascunho: { dados: Record<string, string>; revisao: number }; publicada: { numero: number; dados: Record<string, string> } | null; temAlteracoes: boolean };
}

test.describe.configure({ mode: 'serial' });

test.describe('EMP-6: tela "Sobre a empresa" e aba da Upp', () => {
  let upp: ClienteApi;
  let gestor: ClienteApi;
  const empresa = { id: randomUUID(), nome: `E2E Empresa ${sufixo()}` };
  const fantasia = `Fantasia ${sufixo()}`;

  test.beforeAll(async () => {
    upp = await clienteApi('upp');
    const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
    expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
    const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);
    gestor = await clienteApiDaEmpresa(empresa.id);
  });

  test('vazio: menu, campos em branco, aviso de publicar antes do agente e historico vazio', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTelaCliente(page);
    await expect(page.getByRole('complementary', { name: 'Menu principal' }).getByRole('link', { name: 'Sobre a empresa', exact: true })).toHaveAttribute('aria-current', 'page');
    for (const rotulo of ['Razão social', 'Nome fantasia', 'CNPJ']) await expect(campo(page, rotulo)).toHaveValue('');
    await expect(situacao(page)).toContainText(APROVADO_PUBLIQUE_ANTES);
    await expect(page.getByText(R1_7_TEXTO)).toHaveCount(0);
    await expect(historico(page).getByText(R2_72_VAZIO_TITULO)).toBeVisible();
    await expect(historico(page).getByText(R2_72_VAZIO_TEXTO)).toBeVisible();
    // Nada publicado: nao ha para onde descartar.
    await expect(page.getByRole('button', { name: 'Descartar alterações' })).toHaveCount(0);
    await foto(page, 'cliente-vazio');
  });

  test('CNPJ invalido: erro no campo e nada salvo', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTelaCliente(page);
    await campo(page, 'CNPJ').fill('11.222.333/0001-82');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('CNPJ inválido. Confira os 14 caracteres e os dígitos verificadores.')).toBeVisible();
    expect((await rascunhoNaApi(gestor)).rascunho.dados.cnpj).toBe('');
    await foto(page, 'cliente-cnpj-invalido', campo(page, 'CNPJ'));
  });

  test('salvar e publicar: CNPJ sem mascara vira formatado na tela; publicar pede nota e mostra a versao', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTelaCliente(page);
    await campo(page, 'Razão social').fill('E2E Comércio Ltda');
    await campo(page, 'Nome fantasia').fill(fantasia);
    await campo(page, 'CNPJ').fill(CNPJ_VALIDO);
    await campo(page, 'Setor de atuação').fill('Varejo');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    await expect(campo(page, 'CNPJ')).toHaveValue(CNPJ_VALIDO_FORMATADO);
    const salvo = await rascunhoNaApi(gestor);
    expect(salvo.rascunho.dados.cnpj).toBe(CNPJ_VALIDO);
    expect(salvo.publicada).toBeNull();
    // Antes da 1a publicacao continua o aviso do estado vazio.
    await expect(situacao(page)).toContainText(APROVADO_PUBLIQUE_ANTES);
    await foto(page, 'cliente-rascunho-antes-da-1a-publicacao', situacao(page));

    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const modal = page.getByRole('dialog', { name: R1_6_TITULO });
    await expect(modal).toBeVisible();
    await expect(modal.getByText(R1_6_TEXTO)).toBeVisible();
    // Nota obrigatoria: sem ela, a API recusa e o erro aparece no campo.
    await modal.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(modal.getByText('Escreva uma nota curta sobre esta publicação.')).toBeVisible();
    await modal.getByLabel('Nota da publicação').fill('Primeira publicação');
    await foto(page, 'cliente-confirmar-publicacao');
    await modal.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(modal).toHaveCount(0);

    await expect(situacao(page)).toContainText('Versão 1');
    await expect(situacao(page).getByText('Vigente')).toBeVisible();
    await expect(situacao(page)).not.toContainText(APROVADO_PUBLIQUE_ANTES);
    await expect(itemVersao(page, 1)).toContainText('Primeira publicação');
    await expect(historico(page).getByText(R2_72_VAZIO_TITULO)).toHaveCount(0);
    expect((await rascunhoNaApi(gestor)).publicada?.numero).toBe(1);
    await foto(page, 'cliente-publicado', situacao(page));
  });

  test('rascunho e descartar: aviso de alteracoes nao publicadas; descartar volta ao publicado', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await abrirTelaCliente(page);
    await expect(campo(page, 'CNPJ')).toHaveValue(CNPJ_VALIDO_FORMATADO);
    await expect(page.getByText(R1_7_TEXTO)).toHaveCount(0);
    await campo(page, 'Setor de atuação').fill('Varejo de moda');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(situacao(page)).toContainText(R1_7_TEXTO);
    await expect(situacao(page)).toContainText('Versão 1');
    await foto(page, 'cliente-rascunho', situacao(page));

    await page.getByRole('button', { name: 'Descartar alterações' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await foto(page, 'cliente-confirmar-descarte');
    await modal.getByRole('button', { name: 'Descartar alterações' }).click();
    await expect(modal).toHaveCount(0);
    await expect(campo(page, 'Setor de atuação')).toHaveValue('Varejo');
    await expect(page.getByText(R1_7_TEXTO)).toHaveCount(0);
    const depois = await rascunhoNaApi(gestor);
    expect(depois.rascunho.dados.setor).toBe('Varejo');
    expect(depois.temAlteracoes).toBe(false);
    await foto(page, 'cliente-descartado', situacao(page));
  });

  test('restaurar: versao antiga vai para o rascunho sem publicar; com rascunho alterado pede para substituir', async ({ page, context }) => {
    // Versao 2, publicada pela API, com outro setor.
    const atual = await rascunhoNaApi(gestor);
    expect((await gestor.patch('/tenants/atual/empresa', { revisaoBase: atual.rascunho.revisao, setor: 'Atacado' })).status).toBe(200);
    const v2 = await gestor.post('/tenants/atual/empresa/publish', { nota: 'Setor atacado' });
    expect([200, 201], JSON.stringify(v2.corpo)).toContain(v2.status);

    await entrarComoEmpresa(context, empresa.id);
    await abrirTelaCliente(page);
    await expect(itemVersao(page, 2).getByText('Vigente')).toBeVisible();
    await expect(itemVersao(page, 1)).toBeVisible();

    // O que mudou em cada versao (E6.1): so os campos que mudaram, e a comparacao com a anterior em um clique.
    await expect(itemVersao(page, 2)).toContainText('Mudou: Setor de atuação');
    await expect(itemVersao(page, 1).getByText('Primeira publicação', { exact: true })).toHaveCount(2); // a nota e a linha
    await expect(historico(page).getByText('Não publicado')).toHaveCount(0);
    await itemVersao(page, 2).getByRole('button', { name: 'Ver o que mudou na versão 2' }).click();
    const comparar = page.getByRole('dialog', { name: 'Versão 1 comparada com a versão 2' });
    await expect(comparar).toContainText('Setor de atuação');
    await expect(comparar).toContainText('Varejo');
    await expect(comparar).toContainText('Atacado');
    await expect(comparar).not.toContainText('CNPJ');
    await foto(page, 'cliente-comparar-versoes');
    await page.keyboard.press('Escape');
    await expect(comparar).toHaveCount(0);
    // Ou marcando duas versoes, como no historico do agente.
    await page.getByRole('checkbox', { name: 'Marcar a versão 1 para comparar' }).check({ force: true });
    await page.getByRole('checkbox', { name: 'Marcar a versão 2 para comparar' }).check({ force: true });
    await page.getByRole('button', { name: 'Comparar as 2 versões marcadas' }).click();
    await expect(comparar).toContainText('Atacado');
    await page.keyboard.press('Escape');

    // Ver o conteudo de uma versao (HIS-3), so leitura.
    await itemVersao(page, 1).getByRole('button', { name: 'Ver' }).click();
    const gaveta = page.getByRole('dialog', { name: 'Versão 1' });
    await expect(gaveta).toContainText('Varejo');
    await expect(gaveta).toContainText(CNPJ_VALIDO_FORMATADO);
    await foto(page, 'cliente-ver-versao');
    await page.keyboard.press('Escape');
    await expect(gaveta).toHaveCount(0);

    await itemVersao(page, 1).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
    const restaurar = page.getByRole('dialog', { name: R2_72_RESTAURAR_TITULO(1) });
    await expect(restaurar.getByText(R2_72_RESTAURAR_TEXTO)).toBeVisible();
    await foto(page, 'cliente-confirmar-restauracao');
    await restaurar.getByRole('button', { name: 'Restaurar para o rascunho' }).click();
    await expect(restaurar).toHaveCount(0);
    await expect(campo(page, 'Setor de atuação')).toHaveValue('Varejo');
    await expect(situacao(page)).toContainText(R1_7_TEXTO);
    await expect(situacao(page)).toContainText('Versão 2');
    // O rascunho restaurado aparece no topo do historico, com o que esta diferente da versao publicada.
    const rascunho = historico(page).getByRole('listitem').first();
    await expect(rascunho).toContainText('Não publicado');
    await expect(rascunho).toContainText('Mudou: Setor de atuação');
    const restaurado = await rascunhoNaApi(gestor);
    expect(restaurado.rascunho.dados.setor).toBe('Varejo');
    expect(restaurado.publicada?.numero).toBe(2);
    await foto(page, 'cliente-restaurado', situacao(page));

    // Com alteracoes nao publicadas, a API pede confirmacao e a tela troca para a pergunta de substituir.
    await itemVersao(page, 2).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
    await page.getByRole('dialog', { name: R2_72_RESTAURAR_TITULO(2) }).getByRole('button', { name: 'Restaurar para o rascunho' }).click();
    const substituir = page.getByRole('dialog', { name: R2_72_SUBSTITUIR_TITULO });
    await expect(substituir.getByText(R2_72_SUBSTITUIR_TEXTO(2))).toBeVisible();
    await foto(page, 'cliente-confirmar-substituir-rascunho');
    await substituir.getByRole('button', { name: 'Substituir o rascunho' }).click();
    await expect(substituir).toHaveCount(0);
    await expect(campo(page, 'Setor de atuação')).toHaveValue('Atacado');
    await expect(page.getByText(R1_7_TEXTO)).toHaveCount(0);
  });

  test('dois gestores: quem salva com dados velhos ve o aviso e recarrega', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    try {
      await entrarComoEmpresa(ctxA, empresa.id, { pessoaId: 'e2e-gestor-a', pessoaNome: 'Gestor A' });
      await entrarComoEmpresa(ctxB, empresa.id, { pessoaId: 'e2e-gestor-b', pessoaNome: 'Gestor B' });
      const a = await ctxA.newPage();
      const b = await ctxB.newPage();
      await abrirTelaCliente(a);
      await abrirTelaCliente(b);

      await campo(b, 'Setor de atuação').fill('Setor da pessoa B');
      await b.getByRole('button', { name: 'Salvar alterações' }).click();
      await expect(b.getByText('Alterações salvas.')).toBeVisible();

      await campo(a, 'Diferenciais').fill('Texto da pessoa A');
      await a.getByRole('button', { name: 'Salvar alterações' }).click();
      const aviso = a.getByRole('alert').filter({ hasText: DADOS_MUDARAM });
      await expect(aviso).toBeVisible();
      await foto(a, 'cliente-dados-mudados', aviso);
      await aviso.getByRole('button', { name: 'Recarregar' }).click();
      await expect(aviso).toHaveCount(0);
      await expect(campo(a, 'Setor de atuação')).toHaveValue('Setor da pessoa B');
      await expect(campo(a, 'Diferenciais')).toHaveValue('');
      const final = await rascunhoNaApi(gestor);
      expect(final.rascunho.dados.setor).toBe('Setor da pessoa B');
      expect(final.rascunho.dados.diferenciais).toBe('');
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });

  test('leitor: so leitura, sem salvar, publicar, descartar nem restaurar', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    // O seed nao cria leitor (toda entrada de cliente e gestora): a sessao vem da API e so o papel e trocado.
    await page.route(/\/api\/auth\/sessao$/, async (route) => {
      const resposta = await route.fetch();
      const corpo = await resposta.json();
      await route.fulfill({ response: resposta, json: { ...corpo, papel: 'CLIENTE_LEITOR' } });
    });
    const escritas: string[] = [];
    page.on('request', (req) => {
      if (req.method() !== 'GET' && new URL(req.url()).pathname.startsWith('/api/tenants')) escritas.push(`${req.method()} ${req.url()}`);
    });
    await abrirTelaCliente(page);
    await expect(page.getByText(LEITOR_NAO_EDITA)).toBeVisible();
    for (const rotulo of ['Razão social', 'Nome fantasia', 'CNPJ', 'Setor de atuação', 'Diferenciais', 'Público-alvo']) {
      await expect(campo(page, rotulo)).not.toBeEditable();
    }
    for (const botao of ['Salvar alterações', 'Publicar', 'Descartar alterações', 'Restaurar para o rascunho']) {
      await expect(page.getByRole('button', { name: botao, exact: true })).toHaveCount(0);
    }
    await expect(itemVersao(page, 1).getByRole('button', { name: 'Ver' })).toBeVisible();
    await expect(itemVersao(page, 2).getByRole('button', { name: 'Ver o que mudou na versão 2' })).toBeVisible();
    await foto(page, 'cliente-leitor', situacao(page));
    expect(escritas).toEqual([]);
  });

  test('Upp: aba "Dados da empresa" edita, publica e mostra a versao nova', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/upp/empresas/${empresa.id}`);
    await aguardarCasca(page);
    await page.getByRole('tab', { name: 'Dados da empresa' }).click();
    await expect(campo(page, 'Nome fantasia')).toHaveValue(fantasia);
    await expect(campo(page, 'CNPJ')).toHaveValue(CNPJ_VALIDO_FORMATADO);
    await expect(situacao(page)).toContainText(R1_7_TEXTO);
    await foto(page, 'upp-dados-da-empresa');

    await campo(page, 'Setor de atuação').fill('Setor pela Upp');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Alterações salvas.')).toBeVisible();
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const modal = page.getByRole('dialog', { name: R1_6_TITULO });
    await modal.getByLabel('Nota da publicação').fill('Ajuste pela Upp');
    await modal.getByRole('button', { name: 'Publicar', exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(situacao(page)).toContainText('Versão 3');
    await expect(itemVersao(page, 3)).toContainText('Ajuste pela Upp');
    await expect(page.getByText(R1_7_TEXTO)).toHaveCount(0);
    const publicada = (await rascunhoNaApi(gestor)).publicada;
    expect(publicada?.numero).toBe(3);
    expect(publicada?.dados.setor).toBe('Setor pela Upp');
    await foto(page, 'upp-publicado', situacao(page));
  });
});
