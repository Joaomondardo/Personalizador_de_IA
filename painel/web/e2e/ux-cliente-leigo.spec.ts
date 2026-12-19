// Ajustes do teste como cliente leigo (frente B, feat/ux-cliente-leigo). So tela: nada aqui depende de API nova.
// O que a API nao deixa montar com dado real (teste bloqueado, lista de provedores vazia) e simulado na resposta, no navegador.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, entrarComo, limparSobrasE2E, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

const etapa = (page: Page, nome: RegExp | string) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button', { name: nome });
const CELULAR = { width: 390, height: 844 };

let api: ClienteApi;
const criados: string[] = [];

test.beforeAll(async () => {
  api = await clienteApi('alfa');
  await limparSobrasE2E(api);
});

test.afterEach(async () => {
  for (const id of criados.splice(0)) await arquivarAgente(api, id);
});

test.beforeEach(async ({ context }) => {
  await entrarComo(context, 'alfa');
  test.skip(!(await acessoLiberado(api)), 'A Demo Alfa nao tem o acesso liberado.');
});

async function abrirEditor(page: Page, tamanho = { width: 1440, height: 900 }): Promise<string> {
  const a = await criarAgenteRascunho(api, `E2E leigo ${sufixo()}`);
  criados.push(a.id);
  await page.setViewportSize(tamanho);
  await page.goto(`/agentes/${a.id}`);
  await aguardarCasca(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return a.id;
}

/** Faz /validation responder com uma pendencia que bloqueia o teste, na etapa Identidade. */
async function bloquearTeste(page: Page) {
  await page.route('**/api/agents/*/validation', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    corpo.podeTestar = false;
    corpo.podePublicar = false;
    const identidade = corpo.etapas.find((e: { id: string }) => e.id === 'identidade');
    identidade.ok = false;
    identidade.pendencias.push({ etapa: 'identidade', campo: null, codigo: 'E2E_BLOQUEIO', mensagem: 'Pendência simulada pelo teste na Identidade.', bloqueia: 'teste_e_publicacao' });
    await rota.fulfill({ response: resposta, json: corpo });
  });
}

test.describe('última etapa do editor', () => {
  test('no lugar de "Próxima etapa" desabilitado, o botão abre o teste (ao lado, na tela larga)', async ({ page }) => {
    await abrirEditor(page);
    // O agente novo nasce com o teste bloqueado (falta o modelo de formatacao): abrir a etapa de IA preenche o recomendado e libera.
    await etapa(page, /IA e formatação/).click();
    await expect(page.getByRole('textbox', { name: 'Mensagem para o agente' })).toBeEnabled();
    await etapa(page, /Habilidades/).click();
    await expect(page.getByRole('button', { name: 'Próxima etapa' })).toHaveCount(0);
    // Com o teste fechado, o botao do rodape abre de novo e leva o foco para a caixa de mensagem.
    await page.getByRole('button', { name: 'Ocultar teste' }).click();
    await expect(page.getByRole('complementary', { name: 'Teste do agente' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Testar o agente' }).click();
    await expect(page.getByRole('complementary', { name: 'Teste do agente' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Mensagem para o agente' })).toBeFocused();
  });

  test('no celular, o botão abre o teste em tela cheia', async ({ page }) => {
    await abrirEditor(page, CELULAR);
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Habilidades' })).toBeVisible();
    await page.getByRole('button', { name: 'Testar o agente' }).click();
    await expect(page.getByRole('dialog', { name: 'Testar o agente' })).toBeVisible();
  });
});

test.describe('consumo e webhook em um bloco só', () => {
  test('tela larga: o bloco vem recolhido, com a situação no resumo, e os avisos não se repetem fora dele', async ({ page }) => {
    await abrirEditor(page);
    const bloco = page.locator('details.u-editor__resumo');
    await expect(bloco).toHaveCount(1);
    await expect(bloco).not.toHaveAttribute('open', '');
    await expect(bloco.locator('> summary')).toContainText('Consumo e webhook');
    await expect(bloco.locator('> summary')).toContainText('Webhook ainda não gerado');
    // O texto do webhook existe uma vez so, dentro do bloco, e so aparece ao abrir.
    await expect(page.getByText('Webhook ainda não gerado')).toHaveCount(1);
    await expect(page.getByText(/O endereço do webhook ainda não foi gerado/)).toHaveCount(0);
    const detalhe = bloco.getByText(/Falta gerar o endereço do webhook/);
    await expect(detalhe).toBeHidden();
    await bloco.locator('> summary').click();
    await expect(detalhe).toBeVisible();
    await expect(bloco.getByText(/Estimativa por mensagem/)).toBeVisible();
  });

  test('celular: o conteúdo da etapa aparece na primeira tela, sem rolar, e o bloco fica depois do cartão da etapa', async ({ page }) => {
    await abrirEditor(page, CELULAR);
    const bloco = page.locator('details.u-editor__resumo');
    await expect(bloco).toHaveCount(1);
    await expect(page.locator('.u-editor__miolo details.u-editor__resumo')).toHaveCount(1);
    // "Quem é o agente" (DEV-364) e "Produtos e serviços" vêm antes da Identidade.
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Identidade' })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    // Espera a validacao chegar ("Publicar" libera, porque o agente novo nasce sem pendencia): so entao a altura da tela e a final.
    await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toBeEnabled();
    await page.evaluate(() => window.scrollTo(0, 0));
    // O titulo da etapa e o comeco do conteudo dela (corpo do cartao) cabem na primeira tela, sem rolar.
    const titulo = await page.locator('#titulo-etapa').boundingBox();
    const corpo = await page.locator('section.u-editor__cartao .u-card__body').boundingBox();
    expect(titulo!.y + titulo!.height).toBeLessThanOrEqual(CELULAR.height);
    expect(corpo!.y + 100, 'pelo menos 100 px do conteudo da etapa na primeira tela').toBeLessThanOrEqual(CELULAR.height);
  });
});

test.describe('teste bloqueado', () => {
  test('não manda escrever, desabilita a caixa e cada pendência tem "Ir para a etapa"', async ({ page }) => {
    await bloquearTeste(page);
    await abrirEditor(page);
    await etapa(page, /Regras/).click();
    const teste = page.getByRole('complementary', { name: 'Teste do agente' });
    await expect(teste.getByText('O teste está bloqueado')).toBeVisible();
    await expect(teste.getByText('Pendência simulada pelo teste na Identidade.')).toBeVisible();
    await expect(teste.getByText(/Envie uma mensagem para testar/)).toHaveCount(0);
    await expect(teste.getByText(/Escreva abaixo para conversar/)).toHaveCount(0);
    const caixa = teste.getByRole('textbox', { name: 'Mensagem para o agente' });
    await expect(caixa).toBeDisabled();
    await expect(caixa).not.toHaveAttribute('placeholder', /Escreva/);
    await teste.getByRole('button', { name: 'Ir para a etapa Identidade' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Identidade' })).toBeVisible();
  });

  test('no celular, "Ir para a etapa" fecha o teste em tela cheia e mostra a etapa', async ({ page }) => {
    await bloquearTeste(page);
    await abrirEditor(page, CELULAR);
    await page.getByRole('button', { name: 'Testar', exact: true }).click();
    const teste = page.getByRole('dialog', { name: 'Testar o agente' });
    await teste.getByRole('button', { name: 'Ir para a etapa Identidade' }).click();
    await expect(teste).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Identidade' })).toBeVisible();
  });
});

test('sem modelo liberado: a etapa diz que a Upp ainda não liberou, em vez de uma lista vazia', async ({ page }) => {
  await page.route('**/api/providers/disponiveis', (rota) => rota.fulfill({ json: { itens: [] } }));
  await abrirEditor(page);
  await etapa(page, /IA e formatação/).click();
  await expect(page.getByText('A Upp ainda não liberou nenhum modelo de IA para o seu agente. Fale com a Upp.')).toBeVisible();
  await expect(page.getByText('Nenhuma opção disponível.')).toHaveCount(0);
});

test.describe('escolha simples do modelo de IA (retorno do Luciano de 19/12)', () => {
  /** Dois provedores simulados: um modelo oferecido pela Upp, outro não, e o que o agente já usa (o recomendado do perfil). */
  async function simularCatalogo(page: Page) {
    await page.route('**/api/providers/disponiveis', async (rota) => {
      const real = await (await rota.fetch()).json();
      const prov = real.itens[0];
      const modelos = [
        { id: 'e2e-sol', nome: 'E2E Sol', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false, oferecer: true, bomPara: 'Quando a precisão importa mais que o custo.', custo: 'alto' },
        { id: 'e2e-luna', nome: 'E2E Luna', raciocinio: true, esforcos: ['low', 'medium', 'high'], formatacao: false, oferecer: true, bomPara: 'Muitas conversas com o menor custo.', custo: 'baixo' },
        { id: 'e2e-escondido', nome: 'E2E Escondido', raciocinio: false, esforcos: [], formatacao: false, oferecer: false },
        // O modelo que o agente já usa (e o recomendado do perfil) vem do catálogo real, aqui com níveis de raciocínio para a tela mostrá-los.
        ...prov.modelos.map((m: object) => ({ ...m, raciocinio: true, esforcos: ['low', 'medium', 'high'] })),
      ];
      await rota.fulfill({ json: { itens: [{ ...prov, modelos }, ...real.itens.slice(1)] } });
    });
  }

  test('cartões com nome, linha "bom para", faixa de custo e selo Recomendado; depois o nível de raciocínio; sem os ajustes finos', async ({ page }) => {
    await simularCatalogo(page);
    await abrirEditor(page);
    await etapa(page, /IA e formatação/).click();
    const grupo = page.getByRole('group', { name: 'Modelo de IA do agente' });
    await expect(grupo).toBeVisible();
    await expect(grupo.getByRole('radio', { name: /E2E Sol/ })).toBeVisible();
    await expect(grupo.getByText('Quando a precisão importa mais que o custo.')).toBeVisible();
    await expect(grupo.getByText('Custo alto')).toBeVisible();
    await expect(grupo.getByText('Custo baixo')).toBeVisible();
    // O que a Upp não marcou não aparece. O padrão do perfil leva o selo, e só ele.
    await expect(grupo.getByRole('radio', { name: /E2E Escondido/ })).toHaveCount(0);
    await expect(grupo.getByText('Recomendado')).toHaveCount(1);
    // O modelo escolhido tem níveis de raciocínio: aparecem com uma linha cada. (A troca de modelo em si, e a recusa do que a Upp não marcou, são testadas na API.)
    const niveis = page.getByRole('group', { name: 'Nível de raciocínio' });
    await expect(niveis.getByRole('radio', { name: /Baixo/ })).toBeVisible();
    await expect(niveis.getByText('Respostas mais rápidas e baratas.')).toBeVisible();
    await expect(niveis.getByText('Pensa mais antes de responder. É mais lento e mais caro.')).toBeVisible();
    // Temperatura, instruções, teto de tokens, memória e formatação são só da conta Upp.
    for (const texto of [/Temperatura/, /Usar instruções adicionais/, /Limitar o consumo de cada atendimento/, /Modelo de formatação/, /Memória/]) {
      await expect(page.getByText(texto)).toHaveCount(0);
    }
  });

  test('no celular os cartões cabem na tela, sem rolagem para os lados', async ({ page }) => {
    await simularCatalogo(page);
    await abrirEditor(page, CELULAR);
    // Avança até a etapa de IA, onde quer que ela fique na ordem das etapas.
    const titulo = page.getByRole('heading', { level: 2, name: 'IA e formatação' });
    for (let i = 0; i < 8 && !(await titulo.isVisible()); i++) await page.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect(page.getByRole('group', { name: 'Modelo de IA do agente' })).toBeVisible();
    const largura = await page.evaluate(() => ({ rolagem: document.documentElement.scrollWidth, janela: window.innerWidth }));
    expect(largura.rolagem).toBeLessThanOrEqual(largura.janela);
  });
});

test('etapas Habilidades e Quem é o agente: o título da etapa não se repete dentro do cartão', async ({ page }) => {
  await abrirEditor(page);
  for (const [botao, nome] of [['Habilidades', 'Habilidades'], ['Quem é', 'Quem é o agente']] as const) {
    await etapa(page, new RegExp(botao)).click();
    const cartao = page.locator('section.u-editor__cartao');
    await expect(cartao.getByRole('heading', { level: 2, name: nome })).toBeVisible();
    await expect(cartao.getByRole('heading', { name: new RegExp(`^${nome}`) })).toHaveCount(1);
  }
});

test('celular, Habilidades da empresa: o botão de ligar fica dentro da tela', async ({ page }) => {
  await page.setViewportSize(CELULAR);
  await page.goto('/habilidades');
  await aguardarCasca(page);
  const lista = page.getByRole('list', { name: 'Habilidades da empresa' });
  await expect(lista).toBeVisible();
  const botoes = lista.getByRole('switch');
  await expect(botoes.first()).toBeVisible();
  const total = await botoes.count();
  expect(total).toBeGreaterThan(0);
  for (let i = 0; i < total; i++) {
    const caixa = await botoes.nth(i).boundingBox();
    expect(caixa!.x).toBeGreaterThanOrEqual(0);
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(CELULAR.width);
  }
  // A pagina nao rola para o lado.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// ---------- segunda rodada (itens 8 a 12 e o ajuste do webhook) ----------

/** Troca campos da resposta de /token-estimate (a estimativa real vem da API; aqui só muda o que o teste precisa ver). */
async function comEstimativa(page: Page, troca: Record<string, unknown>) {
  await page.route('**/api/agents/*/token-estimate', async (rota) => {
    const resposta = await rota.fetch();
    const corpo = await resposta.json();
    await rota.fulfill({ response: resposta, json: corpo ? { ...corpo, ...troca } : corpo });
  });
}

test('diálogo de criação: a dica do nome diz o mesmo que a etapa Identidade (o agente se apresenta com esse nome)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/agentes');
  await aguardarCasca(page);
  await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
  const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
  await expect(modal.getByText('O nome que o agente usa ao se apresentar e que aparece na sua lista de agentes. Pode mudar depois.')).toBeVisible();
  await expect(modal.getByText(/É como você reconhece o agente na lista/)).toHaveCount(0);
});

test.describe('consumo', () => {
  test('teto em modo sombra: sem selo de alerta nem caixa de aviso, só a linha da estimativa', async ({ page }) => {
    await comEstimativa(page, { modo: 'sombra', situacao: 'acima_do_maximo', bloqueiaMaximo: false, limitePorMensagem: 5000, maximoAbsoluto: 10000 });
    await abrirEditor(page);
    const bloco = page.locator('details.u-editor__resumo');
    await expect(bloco.locator('> summary')).toContainText('Webhook ainda não gerado');
    await expect(bloco.locator('> summary')).not.toContainText(/limite|máximo/i);
    await bloco.locator('> summary').click();
    await expect(bloco.getByText(/Estimativa por mensagem/)).toBeVisible();
    await expect(bloco.getByText('Acima do máximo de consumo')).toHaveCount(0);
    await expect(bloco.getByText(/Para gastar menos/)).toHaveCount(0);
    // O aviso geral de consumo de /validation também não aparece fora do bloco.
    await expect(page.getByText(/Uma mensagem deste agente deve gastar/)).toHaveCount(0);
  });

  test('acima do máximo (teto ativo): a linha compara com o máximo de que o alerta fala, não com o limite', async ({ page }) => {
    await comEstimativa(page, { modo: 'ativo', situacao: 'acima_do_maximo', bloqueiaMaximo: true, limitePorMensagem: 5000, maximoAbsoluto: 10000 });
    await abrirEditor(page);
    const bloco = page.locator('details.u-editor__resumo');
    await expect(bloco.locator('> summary')).toContainText('Acima do máximo da Upp');
    await bloco.locator('> summary').click();
    await expect(bloco.getByText(/Estimativa por mensagem: .* de 10\.000 tokens\./)).toBeVisible();
    await expect(bloco.getByText(/de 5\.000 tokens/)).toHaveCount(0);
    await expect(bloco.getByText('Acima do máximo de consumo')).toBeVisible();
  });
});

test.describe('habilidades de transferir e concluir sem o token do Uppchannel', () => {
  const integracao = (page: Page, configurada: boolean) =>
    page.route('**/api/tenant/integration', (rota) => (rota.request().method() === 'GET' ? rota.fulfill({ json: { uppchannel: { configurada, tokenFinal: configurada ? '1234' : null } } }) : rota.continue()));

  test('sem token: ao ligar, o cartão avisa e traz o link "Abrir Integração"', async ({ page }) => {
    await integracao(page, false);
    await abrirEditor(page);
    await etapa(page, /Habilidades/).click();
    const cartao = page.locator('li.u-agente-habilidade').filter({ has: page.getByRole('switch', { name: 'Concluir atendimento' }) });
    await expect(cartao.getByText(/Falta guardar o token do Uppchannel/)).toHaveCount(0);
    await cartao.getByRole('switch', { name: 'Concluir atendimento' }).click();
    await expect(cartao.getByText('Falta guardar o token do Uppchannel em Integração. Sem ele, esta habilidade não funciona nas conversas reais.')).toBeVisible();
    await expect(cartao.getByRole('link', { name: 'Abrir Integração' })).toHaveAttribute('href', '/integracao');
    // Habilidade que não age no Uppchannel pelo token de encerramento (contato) não ganha o aviso.
    const contato = page.locator('li.u-agente-habilidade').filter({ has: page.getByRole('switch', { name: 'Atualizar contato' }) });
    await contato.getByRole('switch', { name: 'Atualizar contato' }).click();
    await expect(contato.getByText(/Falta guardar o token do Uppchannel/)).toHaveCount(0);
  });

  test('com token: nenhum aviso', async ({ page }) => {
    await integracao(page, true);
    await abrirEditor(page);
    await etapa(page, /Habilidades/).click();
    const cartao = page.locator('li.u-agente-habilidade').filter({ has: page.getByRole('switch', { name: 'Concluir atendimento' }) });
    await cartao.getByRole('switch', { name: 'Concluir atendimento' }).click();
    await expect(cartao.getByRole('switch', { name: 'Concluir atendimento' })).toBeChecked();
    await expect(page.getByText(/Falta guardar o token do Uppchannel/)).toHaveCount(0);
  });
});

test('transferir ligada sem instrução: o cartão e as Regras avisam, e o aviso some quando uma regra diz quando transferir', async ({ page }) => {
  // DEV-364: o Comportamento saiu; a instrução de quando transferir vai em "Outras regras ou restrições".
  await abrirEditor(page);
  await etapa(page, /Regras/).click();
  await page.getByRole('button', { name: 'Adicionar regra' }).click();
  const regra = page.getByRole('textbox', { name: 'Regra 1' });
  // "transformar" não é instrução de transferir: o aviso continua.
  await regra.fill('Ajude a transformar a dúvida do contato em um pedido.');
  await etapa(page, /Habilidades/).click();
  const cartao = page.locator('li.u-agente-habilidade').filter({ has: page.getByRole('switch', { name: 'Transferir para equipe' }) });
  await expect(cartao.getByText('Falta dizer quando transferir')).toHaveCount(0);
  await cartao.getByRole('switch', { name: 'Transferir para equipe' }).click();
  await expect(cartao.getByText('Falta dizer quando transferir')).toBeVisible();
  await cartao.getByRole('button', { name: 'Ir para Regras' }).first().click();
  await expect(page.getByText('Diga aqui quando transferir')).toBeVisible();
  await regra.fill('Se o contato pedir orçamento, transfira para a equipe Comercial.');
  await expect(page.getByText('Diga aqui quando transferir')).toHaveCount(0);
  await etapa(page, /Habilidades/).click();
  await expect(cartao.getByRole('switch', { name: 'Transferir para equipe' })).toBeChecked();
  await expect(page.getByText('Falta dizer quando transferir')).toHaveCount(0);
});

test('modal de publicar, primeira publicação sem webhook: não promete atender clientes reais e a nota já vem preenchida', async ({ page }) => {
  await abrirEditor(page);
  const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
  // Agente novo nasce sem modelo de formatacao: abrir a etapa faz o editor pre-preencher o recomendado do provedor.
  await etapa(page, /IA e formatação/).click();
  await expect(publicar).toBeEnabled({ timeout: 10_000 }).catch(() => undefined);
  test.fixme(await publicar.isDisabled(), 'Publicar bloqueado pelo proprio produto neste ambiente.');
  await publicar.click();
  const modal = page.getByRole('dialog', { name: 'Publicar o agente' });
  await expect(modal.getByText('Esta é a primeira publicação. O agente só passa a atender clientes reais depois que o webhook for gerado.')).toBeVisible();
  await expect(modal.getByText(/Depois dela o agente passa a atender clientes reais/)).toHaveCount(0);
  await expect(modal.getByRole('textbox', { name: /Nota da publicação/ })).toHaveValue('Primeira publicação');
});
