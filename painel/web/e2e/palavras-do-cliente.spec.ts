// E7.3: o cliente não lê "webhook" nem "token" nas telas de ligação e no editor. O nome técnico só aparece entre parênteses, no passo a passo da
// Integração e na janela do endereço. Duas conferências: os textos escritos nos arquivos (pega também o que só aparece em erro) e a tela aberta.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import ts from 'typescript';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, garantirEmpresaPublicada, sufixo, type ClienteApi } from './ajudantes';
import { expect, test } from './fixtures';

const RAIZ = join(__dirname, '..', 'src', 'app', '(app)');
const TECNICA = /\b(webhooks?|tokens?)\b/i;
/** Os únicos lugares permitidos para o nome técnico, na forma exata. */
const ENTRE_PARENTESES = /\(no Uppchannel, ["“”]?(webhook|token)["“”]?\)/gi;
const COM_PARENTESES = ['integracao/textos.ts'];

const ARQUIVOS = [
  ...readdirSync(join(RAIZ, 'integracao')).map((a) => `integracao/${a}`),
  'agentes/conteudo.tsx',
  'agentes/[id]/conteudo.tsx',
  'agentes/[id]/versoes/conteudo.tsx',
  'agentes/[id]/_componentes/ModalPublicar.tsx',
  'agentes/[id]/_editor/Campos.tsx',
  'agentes/_componentes/ModalWebhookAgente.tsx',
  'agentes/_componentes/AvisoSemWebhook.tsx',
  'agentes/_componentes/AvisoFilaWebhook.tsx',
  'agentes/_componentes/usarSemTokenUppchannel.ts',
  'agentes/[id]/_editor/AvisoSemTokenUppchannel.tsx',
  'agentes/[id]/_editor/AcoesHabilidades.tsx',
  'agentes/[id]/_editor/EtapaHabilidades.tsx',
  'agentes/[id]/_editor/EtapaFormatacao.tsx',
  'agentes/[id]/_editor/vocabulario.ts',
  'bases/_componentes/TestarBase.tsx',
];
/** Textos que só a equipe Upp lê (os termos técnicos ficam) e trechos que `textoDoToken` procura para trocar. */
const DA_UPP = [
  'Consumo e webhook',
  'Webhook',
  'Webhook ativo',
  'Webhook ativo (',
  'Webhook ainda não gerado',
  'Falta gerar o endereço do webhook, que é por onde o Uppchannel envia as mensagens ao agente.',
  'Abrir Webhooks',
  'Gere o endereço na aba Webhooks desta empresa.',
  'Peça a um administrador da Upp para gerar o endereço na aba Webhooks.',
  'depois que o webhook for gerado.',
  'tokens (estimativa).',
  'O endereço do webhook ainda não foi gerado: o agente só responderá conversas reais depois disso.',
  'Falta o cliente guardar o token do Uppchannel em Integração. Sem ele',
  'Peça ao cliente para conferir o token',
];

/** Textos do arquivo: literais, modelos e texto de JSX. Um identificador, uma rota ou um código (sem espaço e sem maiúscula inicial) não é texto. */
function textosDe(arquivo: string): string[] {
  const fonte = ts.createSourceFile(arquivo, readFileSync(join(RAIZ, arquivo), 'utf8'), ts.ScriptTarget.Latest, true, arquivo.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const textos: string[] = [];
  const visitar = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n)) return;
    if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) textos.push(n.text.replace(/\s+/g, ' ').trim());
    ts.forEachChild(n, visitar);
  };
  visitar(fonte);
  return textos.filter((t) => /\s/.test(t) || /^[A-ZÀ-Ý][a-zà-ÿ]+$/.test(t));
}

test('nenhum texto do cliente nos arquivos destas telas usa "webhook" ou "token"', () => {
  const achados = ARQUIVOS.flatMap((arquivo) =>
    textosDe(arquivo)
      .map((t) => (COM_PARENTESES.includes(arquivo) ? t.replace(ENTRE_PARENTESES, '') : t))
      .filter((t) => TECNICA.test(t) && !DA_UPP.some((d) => t === d || t.endsWith(d)))
      .map((t) => `${arquivo}: ${t}`),
  );
  expect(achados).toEqual([]);
});

/** O que a pessoa lê (e ouve, no leitor de tela) dentro do trecho, sem os parênteses permitidos e sem o próprio endereço, que é um valor. */
async function tecnicasNa(alvo: Locator, comParenteses = false): Promise<string[]> {
  const lidos = await alvo.evaluate((el) => [
    ...(el as HTMLElement).innerText.split('\n'),
    ...[...el.querySelectorAll('[aria-label], [title], [placeholder]')].flatMap((x) => ['aria-label', 'title', 'placeholder'].map((a) => x.getAttribute(a) ?? '')),
  ]);
  return lidos
    .map((t) => t.replace(/https?:\/\/\S+|\/webhooks\/\S+/g, ''))
    .map((t) => (comParenteses ? t.replace(ENTRE_PARENTESES, '') : t))
    .filter((t) => TECNICA.test(t));
}

test.describe('na tela', () => {
  let api: ClienteApi;
  let id: string;
  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await garantirEmpresaPublicada(api);
    id = (await criarAgenteRascunho(api, `E2E palavras ${sufixo()}`)).id;
  });
  test.afterAll(async () => arquivarAgente(api, id));
  test.beforeEach(async ({ context, page }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 900 });
  });
  const comChave = (page: Page, configurada: boolean) =>
    page.route('**/api/tenant/integration', (rota) => (rota.request().method() === 'GET' ? rota.fulfill({ json: { uppchannel: { configurada, tokenFinal: configurada ? '1234' : null } } }) : rota.continue()));

  for (const configurada of [false, true]) {
    test(`Integração ${configurada ? 'com' : 'sem'} chave`, async ({ page }) => {
      await comChave(page, configurada);
      await page.goto('/integracao');
      await aguardarCasca(page);
      await expect(page.getByRole('heading', { name: 'O que está ligado' })).toBeVisible();
      await expect(page.getByText('Carregando os agentes publicados')).toHaveCount(0);
      expect(await tecnicasNa(page.getByRole('main'), true)).toEqual([]);
      if (configurada) {
        await page.getByRole('button', { name: 'Remover chave' }).click();
        expect(await tecnicasNa(page.getByRole('dialog'))).toEqual([]);
      }
    });
  }

  test('lista de agentes, com o menu aberto, e histórico', async ({ page }) => {
    await comChave(page, false);
    await page.goto('/agentes');
    await aguardarCasca(page);
    await page.getByRole('button', { name: /^Ações do agente E2E palavras/ }).first().click();
    await expect(page.getByRole('menuitem', { name: 'Ligar ao Uppchannel' })).toBeVisible();
    expect(await tecnicasNa(page.locator('body'))).toEqual([]);
    await page.goto(`/agentes/${id}/versoes`);
    await expect(page.getByRole('heading', { level: 1, name: 'Histórico de versões' })).toBeVisible();
    expect(await tecnicasNa(page.getByRole('main'))).toEqual([]);
  });

  test('editor, janela de publicar e janela do endereço, sem consumo em tokens', async ({ page }) => {
    const pedidos: string[] = [];
    page.on('request', (r) => { if (r.url().includes('token-estimate')) pedidos.push(r.url()); });
    await comChave(page, false);
    await page.goto(`/agentes/${id}`);
    await aguardarCasca(page);
    await page.locator('details.u-editor__resumo > summary').click();
    const etapas = page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button');
    for (const nome of await etapas.allTextContents()) {
      await etapas.filter({ hasText: nome }).first().click();
      expect(await tecnicasNa(page.getByRole('main')), nome).toEqual([]);
    }
    await page.locator('details.u-editor__resumo').getByRole('button', { name: 'Gerar endereço de ligação' }).click();
    const janela = page.getByRole('dialog', { name: /^Endereço de ligação do agente/ });
    await expect(janela.getByText('Este agente ainda não tem endereço de ligação.')).toBeVisible();
    expect(await tecnicasNa(janela, true)).toEqual([]);
    await janela.getByRole('button', { name: 'Gerar endereço de ligação' }).click();
    await expect(janela.getByText(/\/webhooks\//).first()).toBeVisible();
    expect(await tecnicasNa(janela, true)).toEqual([]);
    await janela.getByRole('button', { name: 'Trocar endereço' }).click();
    expect(await tecnicasNa(janela, true)).toEqual([]);
    await janela.getByRole('button', { name: 'Voltar' }).click();
    await janela.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
    await expect(publicar).toBeEnabled({ timeout: 10_000 });
    await publicar.click();
    const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
    await expect(modal.getByText('Falta guardar a chave de acesso do Uppchannel em Integração.', { exact: false })).toBeVisible();
    expect(await tecnicasNa(modal)).toEqual([]);
    expect(pedidos, 'o editor do cliente não pede a estimativa de consumo').toEqual([]);
  });
});
