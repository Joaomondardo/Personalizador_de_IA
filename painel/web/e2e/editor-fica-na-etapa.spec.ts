// Defeito (20/12): na criação do agente, depois de "Adicionar resposta" num card da etapa Conhecimento, o editor às vezes voltava para a
// primeira etapa. Causa: duas recargas do agente em sequência (a da tela e a do aviso em tempo real da base). A segunda cancela a primeira;
// se o cancelamento chegava com o corpo da resposta ainda a caminho, a leitura do corpo virava "sem dados", o editor era desmontado e,
// quando a segunda recarga chegava, montado de novo na primeira etapa. O teste deixa o corpo dessa resposta lento para cair sempre nesse
// intervalo e confere que o editor não é remontado: continua na mesma etapa, com o mesmo elemento na tela.
import { expect, test } from './fixtures';
import { acessoLiberado, aguardarCasca, arquivarAgente, clienteApi, irParaEtapa, limparSobrasE2E, linkDeEntrada, sufixo, type ClienteApi } from './ajudantes';

let api: ClienteApi;
let agenteId: string | undefined;
let produtosOriginais = '';

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
  produtosOriginais = ((await api.get('/tenants/atual/dados')).corpo?.produtos as string | undefined) ?? '';
});

test.afterAll(async () => {
  const vinculos = agenteId ? (((await api.get(`/agents/${agenteId}`)).corpo.conhecimento?.vinculos ?? []) as Array<{ baseId: string }>) : [];
  await arquivarAgente(api, agenteId);
  for (const v of vinculos) await api.post(`/knowledge-bases/${v.baseId}/archive`, {});
  await api.patch('/tenants/atual/dados', { produtos: produtosOriginais });
  await limparSobrasE2E(api);
});

test('criação: depois de "Adicionar resposta" num card, o editor continua na etapa Conhecimento (não é remontado)', async ({ page }) => {
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
  expect((await api.patch('/tenants/atual/dados', { produtos: 'Colchões de molas e ortopédicos.' })).status).toBeLessThan(300);
  const sdr = (await api.get('/profiles')).corpo.itens.find((p: { nome: string }) => p.nome === 'SDR');
  expect(sdr, 'agente "SDR" do catálogo do seed').toBeTruthy();
  const criado = await api.post('/agents', { perfilId: sdr.id, nome: `E2E etapa ${sufixo()}` });
  expect(criado.status).toBe(201);
  agenteId = criado.corpo.id as string;

  // Corpo lento na leitura do agente (GET /api/agents/:id), só depois de ligado: a leitura espera 2,5 s ou o cancelamento do pedido,
  // como numa rede lenta. Cancelado, o corpo falha com AbortError, que é o que o navegador faz.
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (entrada, opcoes) => {
      const resposta = await original(entrada, opcoes);
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const lento = (window as unknown as { corpoLento?: boolean }).corpoLento === true;
      if (!lento || (opcoes?.method ?? 'GET') !== 'GET' || !/\/api\/agents\/[0-9a-f-]{36}$/.test(new URL(url, location.href).pathname)) return resposta;
      const sinal = opcoes?.signal;
      const ler = resposta.json.bind(resposta);
      resposta.json = () =>
        new Promise((resolver, rejeitar) => {
          const cancelar = () => rejeitar(new DOMException('The user aborted a request.', 'AbortError'));
          if (sinal?.aborted) return cancelar();
          const espera = window.setTimeout(() => resolver(ler()), 2500);
          sinal?.addEventListener('abort', () => {
            window.clearTimeout(espera);
            cancelar();
          });
        });
      return resposta;
    };
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(linkDeEntrada('alfa', { pessoaId: 'e2e-etapa', pessoaNome: 'Pessoa da Etapa' }));
  await aguardarCasca(page);
  await page.goto(`/agentes/${agenteId}`);
  await aguardarCasca(page);
  await irParaEtapa(page, 'Conhecimento');

  // Marca o título da etapa: se o editor for remontado, o elemento marcado some, mesmo que a etapa certa volte depois.
  const titulo = page.locator('#titulo-etapa');
  await titulo.evaluate((el) => el.setAttribute('data-e2e-montagem', 'primeira'));
  const marcado = page.locator('#titulo-etapa[data-e2e-montagem="primeira"]');
  const remontou = () => page.evaluate(() => (window as unknown as { e2eRemontou?: boolean }).e2eRemontou === true);
  await page.evaluate(() => {
    const w = window as unknown as { corpoLento?: boolean; e2eRemontou?: boolean };
    w.corpoLento = true;
    new MutationObserver(() => {
      if (!document.querySelector('#titulo-etapa[data-e2e-montagem="primeira"]')) w.e2eRemontou = true;
    }).observe(document.body, { childList: true, subtree: true });
  });

  const cards = page.getByRole('region', { name: 'O que o agente precisa saber' });
  const modal = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
  const adicionar = async (card: string, pergunta: string, resposta: string) => {
    await cards.getByRole('listitem').filter({ hasText: card }).getByRole('button', { name: `Adicionar resposta ao card ${card}` }).click();
    await modal.getByRole('textbox', { name: /^Pergunta/ }).fill(pergunta);
    await modal.getByRole('textbox', { name: /^Resposta/ }).fill(resposta);
    await modal.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(modal).toBeHidden();
  };

  // Primeira resposta: cria a base "Informações de <nome fantasia>" e vincula. Segunda: vai para a mesma base e recarrega o agente.
  await adicionar('Regiões atendidas', 'Quais cidades vocês atendem?', 'Atendemos a capital e a região metropolitana.');
  await expect(page.getByText(/Criamos a base "Informações de .+" para este agente\./)).toBeVisible();
  await adicionar('O que perguntar ao interessado', 'Qual a sua cidade?', 'Perguntar a cidade antes de indicar a loja.');

  // Dá tempo para as recargas (a da tela e as do aviso em tempo real) terminarem, com o corpo lento.
  await page.waitForTimeout(6000);
  expect(await remontou(), 'o editor foi desmontado e montado de novo').toBe(false);
  await expect(marcado).toHaveText('Conhecimento');
  await expect(cards.getByRole('listitem').filter({ hasText: 'Regiões atendidas' })).toBeVisible();
});
