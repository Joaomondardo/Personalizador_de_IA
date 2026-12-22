// Verificacoes 4 e 5 da etapa 4 (docs/fundacao.md, secao 3): as rotas cortadas respondem "nao encontrado", nenhum link leva a
// elas, e nenhum texto do web escreve Uppchannel com grafia errada.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, COMPANY, criarAgenteRascunho, entrarComo, sufixo } from './ajudantes';

const AGENTE_QUALQUER = '00000000-0000-4000-8000-000000000000';

/** Telas que sairam na v2: existiam no projeto antigo e nao vieram (docs/fundacao.md, secao 4). */
const CORTADAS_UPP = ['/upp/precos', '/upp/auditoria', '/upp/ambiente', '/upp/uso-de-ia', `/upp/empresas/${COMPANY.alfa}/agentes/${AGENTE_QUALQUER}/conversas`];
const CORTADAS_CLIENTE = [`/agentes/${AGENTE_QUALQUER}/conversas`, `/agentes/${AGENTE_QUALQUER}/atividade`];
const PADRAO_CORTADO = /\/upp\/(precos|auditoria|ambiente|uso-de-ia)|\/conversas$|\/atividade$/;

test.describe('rotas cortadas respondem "nao encontrado"', () => {
  for (const [conta, rotas] of [['upp', CORTADAS_UPP], ['alfa', CORTADAS_CLIENTE]] as const) {
    for (const rota of rotas) {
      test(`${conta === 'upp' ? 'Upp' : 'cliente'}: ${rota} da 404`, async ({ page, context }) => {
        await entrarComo(context, conta);
        const r = await page.goto(rota);
        expect(r?.status()).toBe(404);
        await expect(page.getByText('Página não encontrada')).toBeVisible();
      });
    }
  }

  test('cliente: /provedores (so da Upp na v2) mostra "Página não encontrada"', async ({ page, context }) => {
    await entrarComo(context, 'alfa');
    await page.goto('/provedores');
    await expect(page.getByText('Página não encontrada')).toBeVisible();
  });
});

test.describe('nenhum link para rota cortada', () => {
  const TELAS = {
    alfa: ['/agentes', '/bases', '/integracao', '/habilidades', '/guias'],
    upp: ['/upp/empresas', `/upp/empresas/${COMPANY.alfa}`, `/upp/empresas/${COMPANY.alfa}/agentes`, `/upp/empresas/${COMPANY.alfa}/bases`, '/upp/perfis', '/upp/administradores', '/upp/guias', '/habilidades', '/provedores'],
  } as const;
  for (const [conta, telas] of Object.entries(TELAS) as Array<[keyof typeof TELAS, readonly string[]]>) {
    test(`${conta === 'upp' ? 'Upp' : 'cliente'}: nenhuma tela do menu tem link para rota cortada${conta === 'alfa' ? ' nem para /provedores' : ''}`, async ({ page, context }) => {
      await entrarComo(context, conta);
      await page.setViewportSize({ width: 1440, height: 900 });
      for (const tela of telas) {
        await page.goto(tela);
        await aguardarCasca(page);
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
        const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
        const ruins = hrefs.filter((h) => PADRAO_CORTADO.test(h.split(/[?#]/)[0]) || (conta === 'alfa' && /^\/provedores/.test(h)));
        expect(ruins, `links para rotas cortadas em ${tela}`).toEqual([]);
      }
    });
  }
});

test('Upp: a aba "Webhooks" da empresa não tem link para a tela de conversas, que saiu', async ({ page, context }) => {
  // O link "Ver conversas" apontava para /upp/empresas/:id/agentes/:id/conversas, rota cortada na v2 (dá 404).
  const api = await clienteApi('alfa');
  const agente = await criarAgenteRascunho(api, `E2E Rotas cortadas ${sufixo()}`);
  try {
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/upp/empresas/${COMPANY.alfa}`);
    await aguardarCasca(page);
    await page.getByRole('tab', { name: /^Webhooks/ }).click();
    const linha = page.getByRole('row').filter({ hasText: agente.nome });
    await expect(linha).toBeVisible();
    await expect(linha.getByRole('link', { name: /conversas/i })).toHaveCount(0);
    const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
    expect(hrefs.filter((h) => PADRAO_CORTADO.test(h.split(/[?#]/)[0]))).toEqual([]);
  } finally {
    await arquivarAgente(api, agente.id);
  }
});

test.describe('grafia do Uppchannel', () => {
  test('nenhum arquivo do web escreve "UppChannel", "Upp Channel" ou usa o canal "helena"', () => {
    const raiz = join(__dirname, '..');
    const achados: string[] = [];
    const varrer = (dir: string) => {
      for (const nome of readdirSync(dir)) {
        const caminho = join(dir, nome);
        if (statSync(caminho).isDirectory()) varrer(caminho);
        else if (/\.(tsx?|css|md|json)$/.test(nome)) {
          if (caminho === __filename) continue; // este arquivo cita as grafias erradas de proposito
          readFileSync(caminho, 'utf8').split('\n').forEach((linha, i) => {
            if (/UppChannel|Upp [Cc]hannel|[Hh]elena/.test(linha)) achados.push(`${relative(raiz, caminho)}:${i + 1}`);
          });
        }
      }
    };
    varrer(join(raiz, 'src'));
    varrer(join(raiz, 'e2e'));
    expect(achados).toEqual([]);
  });
});
