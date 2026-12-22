// DEV-361, entrega 8: a equipe Upp preenche as bases de um cliente em /upp/empresas/:id/bases. O caminho inteiro com MASTER e com UPP, a faixa que
// diz de quem é a base, a situação do documento sem recarregar (8.3), o conflito no mesmo item (8.2) e o que o cliente lê ("Equipe Upp").
// Os dois papéis são os de verdade: a pessoa da equipe tem o acesso dado pela rota do administrador (`entrarComoEquipe`).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, clienteApi, COMPANY, entrarComo, entrarComoEquipe, sufixo, type ClienteApi } from './ajudantes';

const EMPRESA = `/upp/empresas/${COMPANY.alfa}`;
const BASES = `${EMPRESA}/bases`;
const ROTA_BASES = `/tenants/${COMPANY.alfa}/knowledge-bases`;
const PESSOA = 'Teste E2E Upp';

let cliente: ClienteApi;
let upp: ClienteApi;
let nomeEmpresa: string;

test.beforeAll(async () => {
  cliente = await clienteApi('alfa');
  upp = await clienteApi('upp');
  nomeEmpresa = (await upp.get(`/tenants/${COMPANY.alfa}`)).corpo.nome;
  expect(nomeEmpresa).toBeTruthy();
});
test.afterAll(async () => {
  const bases = (await cliente.get('/knowledge-bases?busca=E2E%20Upp')).corpo as Array<{ id: string }>;
  for (const b of bases) await cliente.post(`/knowledge-bases/${b.id}/archive`);
});
test.beforeEach(async ({ context, page }) => {
  await entrarComo(context, 'upp');
  await page.setViewportSize({ width: 1440, height: 900 });
});

const faixa = (page: Page) => page.getByText(`Você está editando uma base do cliente ${nomeEmpresa}.`);

async function novaBase(tipo = 'MISTA'): Promise<{ id: string; nome: string }> {
  const nome = `E2E Upp ${sufixo()}`;
  const r = await upp.post(ROTA_BASES, { nome, tipo });
  expect(r.status, JSON.stringify(r.corpo)).toBe(201);
  return { id: r.corpo.id, nome };
}
async function novaPergunta(baseId: string, pergunta = 'Entregam sábado?'): Promise<string> {
  const r = await upp.post(`${ROTA_BASES}/${baseId}/items/faq`, { pergunta, resposta: 'Sim.' });
  expect(r.status, JSON.stringify(r.corpo)).toBe(202);
  return r.corpo.item.id;
}
async function abrirBase(page: Page, id: string): Promise<void> {
  await page.goto(`${BASES}/${id}`);
  await aguardarCasca(page);
  await expect(faixa(page)).toBeVisible();
}

for (const papel of ['MASTER', 'UPP'] as const) {
  test(`${papel}: da aba "Bases" vazia de filtro à base preenchida, arquivada e restaurada; nenhuma chamada sai para rota do cliente nem é recusada`, async ({ page, context }) => {
    test.setTimeout(90_000);
    if (papel === 'UPP') await entrarComoEquipe(context);
    const chamadas: string[] = [];
    const recusadas: string[] = [];
    page.on('response', (r) => {
      if (r.status() === 403) recusadas.push(new URL(r.url()).pathname);
    });
    page.on('request', (r) => {
      const caminho = new URL(r.url()).pathname;
      if (caminho.startsWith('/api/')) chamadas.push(caminho.slice(4));
    });

    await page.goto(EMPRESA);
    await aguardarCasca(page);
    await expect(page.getByRole('tab')).toHaveText(papel === 'MASTER' ? ['Acesso', 'Dados da empresa', 'Bases', 'Produtos e serviços', 'Agentes', 'Webhooks', 'Falhas'] : ['Dados da empresa', 'Bases', 'Produtos e serviços', 'Agentes']);
    await page.getByRole('tab', { name: 'Bases' }).click();
    await expect(page).toHaveURL(new RegExp(`${BASES}$`));
    await expect(page).toHaveTitle(`Bases · ${nomeEmpresa} · Personalizador`);

    const nome = `E2E Upp ${papel} ${sufixo()}`;
    await page.getByRole('button', { name: 'Nova base' }).first().click();
    const criar = page.getByRole('dialog', { name: 'Nova base de conhecimento' });
    await criar.getByRole('textbox', { name: /^Nome/ }).fill(nome);
    await criar.getByRole('button', { name: /^Criar/ }).click();
    await expect(page).toHaveURL(new RegExp(`${BASES}/[0-9a-f-]{36}$`));
    await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    await expect(faixa(page)).toBeVisible();
    await expect(page).toHaveTitle(`${nome} · ${nomeEmpresa} · Personalizador`);
    await expect(page.getByRole('tab', { name: 'Testar base' })).toBeVisible();

    await page.getByRole('button', { name: 'Adicionar pergunta e resposta' }).click();
    const faq = page.getByRole('dialog', { name: 'Adicionar pergunta e resposta' });
    await faq.getByRole('textbox', { name: /^Pergunta/ }).fill('Entregam sábado?');
    await faq.getByRole('textbox', { name: /^Resposta/ }).fill('Sim.');
    await faq.getByRole('button', { name: 'Adicionar', exact: true }).click();
    await expect(page.getByText('Entregam sábado?')).toBeVisible();

    // O documento fica pronto sem recarregar a página.
    await page.getByRole('button', { name: 'Enviar documento' }).click();
    const doc = page.getByRole('dialog', { name: 'Enviar documento' });
    await doc.locator('input[type=file]').setInputFiles({ name: 'precos.txt', mimeType: 'text/plain', buffer: Buffer.from('O corte custa cinquenta reais.') });
    await doc.getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(doc).toBeHidden();
    await expect(page.getByRole('row').filter({ hasText: 'precos' }).getByText('Pronto')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('row').filter({ hasText: 'Entregam sábado?' }).getByText('Pronto')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: 'Editar a pergunta Entregam sábado?' }).click();
    const painel = page.getByRole('dialog', { name: 'Editar pergunta e resposta' });
    await painel.getByRole('textbox', { name: /^Resposta/ }).fill('Sim, até as 12h.');
    await painel.getByRole('button', { name: 'Salvar' }).click();
    await expect(painel).toBeHidden();

    await page.getByRole('button', { name: /^Arquivar o item precos/ }).click();
    const item = page.getByRole('dialog', { name: `Arquivar este item da base do cliente ${nomeEmpresa}?` });
    await item.getByRole('button', { name: 'Arquivar item' }).click();
    await expect(page.getByRole('row').filter({ hasText: 'precos' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Arquivar base' }).click();
    await page.getByRole('dialog', { name: `Arquivar a base ${nome} do cliente ${nomeEmpresa}?` }).getByRole('button', { name: 'Arquivar base' }).click();
    await expect(page.getByText('Esta base está arquivada')).toBeVisible();
    await page.getByRole('button', { name: 'Restaurar base' }).first().click();
    await expect(page.getByText('Esta base está arquivada')).toHaveCount(0);

    await page.getByRole('tab', { name: 'Histórico de revisões' }).click();
    await expect(page.getByRole('cell', { name: 'Equipe Upp' }).first()).toBeVisible();

    // De volta à lista da empresa, com a aba "Bases" aberta, busca e tipo.
    await page.getByRole('link', { name: 'Bases de conhecimento' }).click();
    await expect(page).toHaveURL(new RegExp(`${BASES}$`));
    await expect(page.getByRole('tab', { name: 'Bases' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('searchbox', { name: 'Buscar bases pelo nome' }).fill(nome);
    await expect(page.getByRole('link', { name: nome })).toHaveAttribute('href', new RegExp(`^${BASES}/[0-9a-f-]{36}$`));
    await page.getByRole('radio', { name: 'Links' }).or(page.getByRole('button', { name: 'Links', exact: true })).or(page.getByRole('tab', { name: 'Links', exact: true })).first().click();
    await expect(page.getByText('Nenhuma base encontrada')).toBeVisible();

    expect(chamadas.some((c) => c.startsWith(ROTA_BASES))).toBe(true);
    expect(chamadas.filter((c) => /^\/(knowledge-bases|agents|tenant)(\/|$)/.test(c))).toEqual([]);
    expect(recusadas).toEqual([]);
  });
}

for (const papel of ['MASTER', 'UPP'] as const) {
  test(`${papel}: "Testar base" responde com os trechos, gasta só a cota da Upp e nenhuma chamada sai para rota do cliente`, async ({ page, context }) => {
    if (papel === 'UPP') await entrarComoEquipe(context);
    const base = await novaBase('FAQ');
    await novaPergunta(base.id);
    await expect.poll(async () => (await upp.get(`${ROTA_BASES}/${base.id}`)).corpo.itens[0].status, { timeout: 30_000 }).toBe('PRONTO');
    const doCliente = async (): Promise<number> => (await cliente.get(`/knowledge-bases/${base.id}/test`)).corpo.restanteHoje;
    const antes = await doCliente();
    const daUpp = (await upp.get(`${ROTA_BASES}/${base.id}/test`)).corpo.restanteHoje as number;
    const foraDaEmpresa: string[] = [];
    page.on('request', (r) => {
      const caminho = new URL(r.url()).pathname;
      if (caminho.startsWith('/api/knowledge-bases')) foraDaEmpresa.push(caminho);
    });

    await abrirBase(page, base.id);
    await page.getByRole('tab', { name: 'Testar base' }).click();
    await expect(page.getByText(`Restam ${daUpp} perguntas da Upp hoje nesta empresa`)).toBeVisible();
    await expect(page.getByText('Estas perguntas não gastam a cota do cliente.')).toBeVisible();
    await page.getByRole('textbox', { name: 'Pergunta para a base' }).fill('Entregam sábado?');
    await page.getByRole('button', { name: 'Perguntar' }).click();
    const conversa = page.getByRole('log', { name: 'Conversa de teste da base' });
    await expect(conversa.getByText('1 trecho usado')).toBeVisible();
    await expect(page.getByText(`Restam ${daUpp - 1} perguntas da Upp hoje nesta empresa`)).toBeVisible();
    await expect(faixa(page)).toBeVisible();
    expect(await doCliente()).toBe(antes);
    expect(foraDaEmpresa).toEqual([]);
  });
}

test('"Testar base" pela Upp: sem chave, cota esgotada e motor antigo falam com a equipe, e não mandam "falar com a Upp"', async ({ page }) => {
  const base = await novaBase('FAQ');
  const estado = { disponivel: false, motivo: 'SEM_PROVEDOR', arquivada: false, itens: { prontos: 1, processando: 0, comErro: 0 }, provedor: null, limiteDiario: 100, restanteHoje: 100 };
  let resposta: object = estado;
  await page.route(new RegExp(`/api${ROTA_BASES}/${base.id}/test$`), (rota) => rota.fulfill({ json: resposta }));
  await page.route(new RegExp(`/api${ROTA_BASES}/${base.id}/test/questions$`), (rota) => rota.fulfill({ status: 503, json: { codigo: 'MOTOR_DESATUALIZADO', mensagem: 'x' } }));
  const abrirTeste = async () => {
    await abrirBase(page, base.id);
    await page.getByRole('tab', { name: 'Testar base' }).click();
  };
  await abrirTeste();
  await expect(page.getByText('A Upp não tem uma chave de IA ativa para testar a base. Um administrador da Upp pode cadastrar em Provedores.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Pergunta para a base' })).toBeDisabled();

  resposta = { ...estado, disponivel: true, motivo: null, restanteHoje: 0 };
  await abrirTeste();
  await expect(page.getByText('A cota de 100 perguntas de teste de base da Upp nesta empresa acabou. Ela volta amanhã.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Pergunta para a base' })).toBeDisabled();

  resposta = { ...estado, disponivel: true, motivo: null };
  await abrirTeste();
  await page.getByRole('textbox', { name: 'Pergunta para a base' }).fill('Entregam sábado?');
  await page.getByRole('button', { name: 'Perguntar' }).click();
  await expect(page.getByText('O teste da base ainda não está disponível neste servidor. O motor precisa ser atualizado.')).toBeVisible();
  await expect(page.getByText(/Fale com a Upp|Avise a Upp/)).toHaveCount(0);
});

test('o cliente lê "Equipe Upp" no histórico, e o nome da pessoa não aparece na tela dele', async ({ page, context }) => {
  const base = await novaBase('FAQ');
  await novaPergunta(base.id);
  await context.clearCookies();
  await entrarComo(context, 'alfa');
  await page.goto(`/bases/${base.id}`);
  await aguardarCasca(page);
  await expect(page.getByText(/Você está editando uma base do cliente/)).toHaveCount(0);
  await page.getByRole('tab', { name: 'Histórico de revisões' }).click();
  await expect(page.getByRole('cell', { name: 'Equipe Upp' })).toBeVisible();
  await expect(page.getByText(PESSOA)).toHaveCount(0);
});

for (const tela of [{ nome: 'computador', width: 1440, height: 700 }, { nome: 'celular', width: 375, height: 667 }]) {
  test(`${tela.nome}: a faixa com o nome do cliente continua visível ao rolar, não pode ser fechada e é anunciada`, async ({ page }) => {
    await page.setViewportSize({ width: tela.width, height: tela.height });
    const base = await novaBase('FAQ');
    for (let i = 0; i < 12; i++) await novaPergunta(base.id, `Pergunta número ${i}?`);
    await abrirBase(page, base.id);
    const aviso = page.getByRole('alert').filter({ has: faixa(page) });
    await expect(aviso).toContainText('O cliente vê suas alterações como "Equipe Upp".');
    await expect(aviso.locator('svg')).toBeVisible();
    await expect(aviso.getByRole('button')).toHaveCount(0);
    await page.getByRole('row').last().scrollIntoViewIfNeeded();
    expect(await page.locator('#conteudo').evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
    await expect(faixa(page)).toBeInViewport({ ratio: 1 });
    // Nada passa por cima dela.
    const porCima = await aviso.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    expect(porCima).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('conflito entre duas abas: o segundo a salvar lê o motivo e não perde o texto; arquivar o que já mudou também avisa', async ({ page, context }) => {
  const base = await novaBase('FAQ');
  await novaPergunta(base.id);
  await abrirBase(page, base.id);
  const outra = await context.newPage();
  await abrirBase(outra, base.id);

  await page.getByRole('button', { name: 'Editar a pergunta Entregam sábado?' }).click();
  const painel = page.getByRole('dialog', { name: 'Editar pergunta e resposta' });
  const resposta = painel.getByRole('textbox', { name: /^Resposta/ });
  await resposta.fill('Texto que não pode se perder.');

  await outra.getByRole('button', { name: 'Editar a pergunta Entregam sábado?' }).click();
  const painelDaOutra = outra.getByRole('dialog', { name: 'Editar pergunta e resposta' });
  await painelDaOutra.getByRole('textbox', { name: /^Resposta/ }).fill('Sim, até as 12h.');
  await painelDaOutra.getByRole('button', { name: 'Salvar' }).click();
  await expect(painelDaOutra).toBeHidden();

  await painel.getByRole('button', { name: 'Salvar' }).click();
  await expect(painel.getByText('Esta pergunta foi alterada por outra pessoa enquanto você editava. Nada foi salvo.')).toBeVisible();
  await expect(resposta).toHaveValue('Texto que não pode se perder.');
  const itens = (await cliente.get(`/knowledge-bases/${base.id}`)).corpo.itens;
  expect(itens.map((i: { resposta: string }) => i.resposta)).toEqual(['Sim, até as 12h.']);

  // A primeira aba ainda mostra a versão antiga: arquivar também é recusado, com o motivo na confirmação.
  page.once('dialog', (d) => d.accept());
  await painel.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Arquivar o item Entregam sábado?' }).click();
  const confirmar = page.getByRole('dialog', { name: `Arquivar este item da base do cliente ${nomeEmpresa}?` });
  await confirmar.getByRole('button', { name: 'Arquivar item' }).click();
  await expect(confirmar.getByText('Este item foi alterado por outra pessoa. Nada foi feito.')).toBeVisible();
  expect((await cliente.get(`/knowledge-bases/${base.id}`)).corpo.itens).toHaveLength(1);
});

test.describe('situação dos documentos (8.3)', () => {
  /** Segura o item em "Processando" na resposta da base e conta as consultas. */
  async function segurar(page: Page, baseId: string) {
    const estado = { consultas: 0, status: 'PROCESSANDO', falhar: false };
    await page.route(new RegExp(`/api${ROTA_BASES}/${baseId}$`), async (rota) => {
      estado.consultas++;
      if (estado.falhar) return rota.abort();
      const r = await rota.fetch();
      const corpo = await r.json();
      await rota.fulfill({ response: r, json: { ...corpo, itens: corpo.itens.map((i: object) => ({ ...i, status: estado.status })) } });
    });
    return estado;
  }
  const passar = async (page: Page, segundos: number) => {
    for (let i = 0; i < segundos; i++) {
      await page.clock.runFor(1000);
      await page.waitForTimeout(15); // deixa a resposta real chegar entre um segundo e outro do relógio simulado
    }
  };

  test('consulta a cada 5 s; depois de 2 min, a cada 30 s; para quando o item fica pronto', async ({ page }) => {
    const base = await novaBase('FAQ');
    await novaPergunta(base.id);
    const estado = await segurar(page, base.id);
    await page.clock.install();
    await abrirBase(page, base.id);
    const linha = page.getByRole('row').filter({ hasText: 'Entregam sábado?' });
    await expect(linha.getByText('Processando')).toBeVisible();

    let antes = estado.consultas;
    await passar(page, 60);
    expect(estado.consultas - antes).toBeGreaterThanOrEqual(10);
    expect(estado.consultas - antes).toBeLessThanOrEqual(12);
    await passar(page, 65);
    antes = estado.consultas;
    await passar(page, 90);
    expect(estado.consultas - antes).toBeGreaterThanOrEqual(2);
    expect(estado.consultas - antes).toBeLessThanOrEqual(4);

    estado.status = 'PRONTO';
    await passar(page, 31);
    await expect(linha.getByText('Pronto')).toBeVisible();
    antes = estado.consultas;
    await passar(page, 40);
    expect(estado.consultas).toBe(antes);
  });

  test('com a aba do navegador escondida, faz uma pausa e consulta ao voltar', async ({ page }) => {
    const base = await novaBase('FAQ');
    await novaPergunta(base.id);
    const estado = await segurar(page, base.id);
    await page.clock.install();
    await abrirBase(page, base.id);
    await expect(page.getByText('Processando').first()).toBeVisible();
    const mudarVisibilidade = (valor: 'hidden' | 'visible') =>
      page.evaluate((v) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => v === 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      }, valor);
    await mudarVisibilidade('hidden');
    await passar(page, 1);
    const antes = estado.consultas;
    await passar(page, 30);
    expect(estado.consultas).toBe(antes);
    await mudarVisibilidade('visible');
    await expect.poll(() => estado.consultas).toBe(antes + 1);
  });

  test('se a consulta falha, avisa com "Tentar de novo" e não derruba a tela nem o texto digitado', async ({ page }) => {
    const base = await novaBase('FAQ');
    await novaPergunta(base.id);
    const estado = await segurar(page, base.id);
    await abrirBase(page, base.id);
    await page.getByRole('button', { name: 'Editar a pergunta Entregam sábado?' }).click();
    const resposta = page.getByRole('dialog', { name: 'Editar pergunta e resposta' }).getByRole('textbox', { name: /^Resposta/ });
    await resposta.fill('Texto que não pode se perder.');
    estado.falhar = true;
    const aviso = page.getByText('Não foi possível atualizar a situação dos documentos.');
    await expect(aviso).toBeVisible({ timeout: 15_000 });
    await expect(resposta).toHaveValue('Texto que não pode se perder.');

    page.once('dialog', (d) => d.accept());
    await page.getByRole('dialog', { name: 'Editar pergunta e resposta' }).getByRole('button', { name: 'Cancelar' }).click();
    estado.falhar = false;
    estado.status = 'PRONTO';
    await page.getByRole('alert').filter({ has: aviso }).getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(aviso).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: 'Entregam sábado?' }).getByText('Pronto')).toBeVisible();
  });
});

test('a conta da Upp não tem a aba "Bases"; base ou empresa que não existe mostra o aviso certo, com volta', async ({ page }) => {
  const nada = '00000000-0000-4000-8000-000000000000';
  for (const caminho of [`/upp/empresas/${COMPANY.upp}`, `/upp/empresas/${COMPANY.upp}/bases`]) {
    await page.goto(caminho);
    await aguardarCasca(page);
    await expect(page.getByRole('tab', { name: 'Acesso' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Bases' })).toHaveCount(0);
  }
  await page.goto(`${BASES}/${nada}`);
  await expect(page.getByText('Base não encontrada')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar para as bases' })).toHaveAttribute('href', BASES);
  for (const empresa of [nada, COMPANY.upp]) {
    await page.goto(`/upp/empresas/${empresa}/bases/${nada}`);
    await expect(page.getByText('Empresa não encontrada')).toBeVisible();
  }
});

test('trocar de aba a partir de "Bases" volta ao endereço da empresa, e o botão voltar do navegador reabre "Bases"', async ({ page }) => {
  await page.goto(BASES);
  await aguardarCasca(page);
  await expect(page.getByRole('searchbox', { name: 'Buscar bases pelo nome' })).toBeVisible();
  await page.getByRole('tab', { name: 'Falhas' }).click();
  await expect(page).toHaveURL(new RegExp(`${EMPRESA}$`));
  await expect(page.getByRole('tab', { name: 'Falhas' })).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${BASES}$`));
  await expect(page.getByRole('tab', { name: 'Bases' })).toHaveAttribute('aria-selected', 'true');
});
