// Troca de tela que não fica parada (QA de 19/12: "criei o agente pelo catálogo e ele não abriu no editor"; e o e2e
// catalogo-capturas › Upp: aba "Catálogo" do perfil, que falhou quatro vezes num clique que deveria navegar).
//
// A causa é um defeito do React que vem dentro do Next 15.5 (corrigido só a partir do React 19.3 / Next 16): na PRIMEIRA ida a uma
// tela, se o arquivo JavaScript dela termina de carregar numa janela de poucos milissegundos, o aviso de "carregou" se perde e a troca
// de tela fica estacionada até a próxima interação (por isso "repetido sozinho, passou"). Na prática acontece em 1 a 3% das vezes, o
// que não serve de teste.
//
// Aqui a situação é montada de propósito, sempre igual: o teste segura o arquivo da tela de destino, espera o React ficar à espera
// dele, retira o aviso (é o que o defeito faz) e só então libera o arquivo. Sem o DestravaNavegacao (src/componentes) a tela nunca
// troca; com ele, troca na conferência seguinte. Este teste e o DestravaNavegacao saem juntos quando o Next for atualizado: se a
// situação deixar de poder ser montada, o teste falha dizendo isso, em vez de passar sem testar nada.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, clienteApi, entrarComo, limparSobrasE2E, sufixo, type ClienteApi } from './ajudantes';

/** Arquivo JavaScript (`page-….js`) da tela de uma rota com `[id]`, como o Next o publica. */
const arquivoDaTela = (rota: string) => new RegExp(`/_next/static/chunks/app/.*${rota}/(?:%5Bid%5D|\\[id\\])/page-[^/]+\\.js`);

/**
 * Monta a situação do defeito: segura o arquivo da tela de destino, dispara a navegação, espera o React ficar à espera do arquivo,
 * retira o aviso que o acordaria e libera o arquivo. Depois disto, sem ajuda, a troca de tela fica estacionada para sempre.
 * `telaQuieta` espera a tela de origem terminar o que ainda estava fazendo (qualquer atualização dela DEPOIS de o arquivo chegar
 * desestacionaria a troca por acaso, e o teste passaria sem provar nada).
 */
async function perderOAvisoDeCarregou(page: Page, arquivo: RegExp, navegar: () => Promise<void>, telaQuieta?: () => Promise<void>): Promise<void> {
  let liberar!: () => void;
  const liberado = new Promise<void>((resolver) => (liberar = resolver));
  let pedidos = 0;
  await page.route(arquivo, async (route) => {
    pedidos++;
    await liberado;
    await route.continue();
  });
  try {
    await navegar();
    await expect
      .poll(() => pedidos, { timeout: 15_000, message: 'O arquivo da tela de destino não foi pedido depois da navegação (já estava carregado?): a situação do defeito não pôde ser montada.' })
      .toBeGreaterThan(0);
    await telaQuieta?.();
    // O React guarda, na fronteira de carregamento (Suspense), o que ele está esperando. A espera pelo arquivo da tela aparece ali como
    // "blocked", com a lista de quem avisar quando o arquivo chegar: é essa lista que o defeito deixa sem efeito.
    await page
      .waitForFunction(
        () => {
          /* eslint-disable @typescript-eslint/no-explicit-any */
          const chave = Object.keys(document).find((k) => k.startsWith('__reactContainer$'));
          if (!chave) return false;
          const raiz = (document as any)[chave].stateNode;
          const vistos = new Set<any>();
          const pilha: any[] = [raiz.current, raiz.current.alternate];
          let retirados = 0;
          while (pilha.length) {
            const fibra = pilha.pop();
            if (!fibra || vistos.has(fibra)) continue;
            vistos.add(fibra);
            if (fibra.tag === 13 && fibra.updateQueue instanceof Set) {
              for (const espera of fibra.updateQueue) {
                if (espera && espera.status === 'blocked' && Array.isArray(espera.value) && espera.value.length > 0) {
                  espera.value = null;
                  espera.reason = null;
                  (window as any).__esperaSemAviso = espera;
                  retirados++;
                }
              }
            }
            pilha.push(fibra.sibling, fibra.child);
          }
          return retirados > 0;
        },
        undefined,
        { timeout: 15_000, polling: 50 },
      )
      .catch(() => {
        throw new Error('O React não ficou à espera do arquivo da tela de destino: a situação do defeito não pôde ser montada (o Next foi atualizado? Então este teste e o DestravaNavegacao podem sair).');
      });
  } finally {
    liberar();
  }
  // O arquivo chegou e ninguém foi avisado: daqui em diante, só o DestravaNavegacao (ou outra interação) faz a tela trocar.
  await page.waitForFunction(() => (window as any).__esperaSemAviso.status !== 'blocked', undefined, { timeout: 15_000 });
  await page.unroute(arquivo);
}

test.describe('a troca de tela não fica parada quando o aviso de "carregou" se perde', () => {
  test('Upp: o clique no perfil, em /upp/perfis, abre o perfil', async ({ page, context }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await entrarComo(context, 'upp');
    await page.goto('/upp/perfis');
    await aguardarCasca(page);
    const perfil = page.getByRole('link', { name: 'Atendimento geral' }).first();
    await expect(perfil).toBeVisible();

    await perderOAvisoDeCarregou(page, arquivoDaTela('/upp/perfis'), () => perfil.click());

    await expect(page).toHaveURL(/\/upp\/perfis\/[0-9a-f-]{36}$/, { timeout: 15_000 });
    await expect(page.getByRole('tablist').getByRole('tab', { name: /^Catálogo/ })).toBeVisible();
  });

  test.describe('cliente', () => {
    let api: ClienteApi;

    test.beforeAll(async () => {
      api = await clienteApi('alfa');
      await limparSobrasE2E(api);
    });

    // O agente criado é arquivado (nunca apagado) mesmo quando o teste falha.
    test.afterEach(async () => {
      await limparSobrasE2E(api);
    });

    test('o agente criado pelo catálogo abre no editor', async ({ page, context }) => {
      await entrarComo(context, 'alfa');
      test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/agentes');
      await aguardarCasca(page);
      const nome = `E2E destrava ${sufixo()}`;
      await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
      const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
      await modal.getByRole('radio', { name: /Atendimento geral/ }).check({ force: true });
      await modal.getByRole('textbox', { name: /Nome do agente/ }).fill(nome);

      // Como no QA: a lista recarrega e mostra o agente novo ("o agente ficou na lista") antes de o arquivo do editor chegar.
      // O aviso de "Agente criado" some sozinho em 5 s e, ao sumir, desestaciona a troca por acaso: com o mouse em cima ele não some,
      // e o teste prova que o editor abre sem depender disso.
      await perderOAvisoDeCarregou(
        page,
        arquivoDaTela('/agentes'),
        () => modal.getByRole('button', { name: 'Criar agente' }).click(),
        async () => {
          await expect(modal).toBeHidden();
          await expect(page.getByText(nome, { exact: true }).first()).toBeVisible();
          await page.getByRole('status').filter({ hasText: 'Agente criado como rascunho' }).hover();
        },
      );

      await expect(page).toHaveURL(/\/agentes\/[0-9a-f-]{36}$/, { timeout: 15_000 });
      await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    });
  });
});
