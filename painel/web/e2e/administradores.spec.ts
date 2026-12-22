// P9, passo 4 (web): estado "sem acesso administrativo", menu por papel, tela /upp/administradores (so MASTER) e a pergunta da PortaEntrada.
// O livro de administradores e imutavel no banco de desenvolvimento: NENHUM teste aqui concede ou revoga de verdade. As rotas de escrita
// (POST em /upp-admins, /upp-admins/revoke e /upp-admins/team...) sao sempre interceptadas e nao chegam a API; a leitura real so e usada onde o teste prova o contrato.
// Entradas reais usam pessoas ficticias do seed (e2e-upp, MASTER) ou uma pessoa sem concessao (e2e-upp-sem-master), que o seed nao cria.
import type { Page, Route } from '@playwright/test';
import { expect, test } from './fixtures';
import { COMPANY, entrarComo, linkDeEntrada, URL_WEB } from './ajudantes';

const CONTA_UPP = { id: COMPANY.upp, nome: 'Upp', tipo: 'UPP' };
const json = (route: Route, status: number, corpo: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
const erro = (route: Route, status: number, codigo: string, mensagem = 'Mensagem da API.') => json(route, status, { codigo, mensagem });

/** Simula o que GET /auth/sessao devolve, sem mexer em sessao real (cobre papeis que o seed nao cria). */
async function simularSessao(page: Page, papel: string, extras: { assinada: boolean; pessoa: { id?: string; nome?: string } | null }) {
  await page.route(/\/api\/auth\/sessao$/, (route) => json(route, 200, { conta: CONTA_UPP, pessoa: extras.pessoa, papel, assinada: extras.assinada }));
}

/** Caminhos /api/* chamados pela pagina (sem consulta). */
function observarChamadas(page: Page): string[] {
  const chamadas: string[] = [];
  page.on('request', (req) => {
    const u = new URL(req.url());
    if (u.pathname.startsWith('/api/')) chamadas.push(`${req.method()} ${u.pathname}`);
  });
  return chamadas;
}

interface Admin {
  pessoaId: string;
  pessoaRotulo: string;
  papel: 'MASTER' | 'UPP';
  concedidoEm: string;
  concedidoPorNome: string;
  concedidoPorOperador: boolean;
}
const admin = (pessoaId: string, pessoaRotulo: string, operador = false): Admin => ({
  pessoaId,
  pessoaRotulo,
  papel: 'MASTER',
  concedidoEm: '2026-12-10T12:00:00.000Z',
  concedidoPorNome: operador ? 'operador: instalacao' : 'Carla Souza',
  concedidoPorOperador: operador,
});
const daEquipe = (pessoaId: string, pessoaRotulo: string): Admin => ({ ...admin(pessoaId, pessoaRotulo), papel: 'UPP' });
const registro = (acao: 'CONCEDER' | 'REVOGAR', pessoaId: string, motivo: string, dia: number, papel: 'MASTER' | 'UPP' = 'MASTER') => ({
  acao,
  papel,
  pessoaId,
  pessoaRotulo: acao === 'CONCEDER' ? `Nome ${pessoaId}` : null,
  responsavelNome: 'Carla Souza',
  porOperador: false,
  motivo,
  criadoEm: `2026-12-${String(dia).padStart(2, '0')}T12:00:00.000Z`,
});

interface Simulacao {
  lista: (() => { status: number; corpo: unknown }) | { status: number; corpo: unknown };
  historico?: (cursor: string | null) => { status: number; corpo: unknown };
  /** Resposta das escritas. Padrao: 201 (conceder) e 204 (revogar). */
  conceder?: { status: number; corpo?: unknown };
  revogar?: { status: number; corpo?: unknown };
  darEquipe?: { status: number; corpo?: unknown };
  tirarEquipe?: { status: number; corpo?: unknown };
}
interface Capturas {
  corpos: { conceder: unknown[]; revogar: unknown[]; darEquipe: unknown[]; tirarEquipe: unknown[] };
  cursores: Array<string | null>;
  listagens: number;
}

/** Intercepta /upp-admins (GET e POST), /history, /revoke e /team.... Nenhuma escrita chega a API. */
async function simularApi(page: Page, s: Simulacao): Promise<Capturas> {
  const cap: Capturas = { corpos: { conceder: [], revogar: [], darEquipe: [], tirarEquipe: [] }, cursores: [], listagens: 0 };
  await page.route(/\/api\/upp-admins(\?.*)?$/, async (route) => {
    if (route.request().method() === 'POST') {
      cap.corpos.conceder.push(route.request().postDataJSON());
      const r = s.conceder ?? { status: 201, corpo: admin('x', 'x') };
      return json(route, r.status, r.corpo ?? null);
    }
    cap.listagens += 1;
    const r = typeof s.lista === 'function' ? s.lista() : s.lista;
    return json(route, r.status, r.corpo);
  });
  await page.route(/\/api\/upp-admins\/history/, async (route) => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor');
    cap.cursores.push(cursor);
    const r = s.historico ? s.historico(cursor) : { status: 200, corpo: { itens: [], proximoCursor: null } };
    return json(route, r.status, r.corpo);
  });
  await page.route(/\/api\/upp-admins\/revoke$/, async (route) => {
    cap.corpos.revogar.push(route.request().postDataJSON());
    const r = s.revogar ?? { status: 204 };
    if (r.status === 204) return route.fulfill({ status: 204 });
    return json(route, r.status, r.corpo ?? null);
  });
  await page.route(/\/api\/upp-admins\/team(\/revoke)?$/, async (route) => {
    const tirar = route.request().url().endsWith('/revoke');
    cap.corpos[tirar ? 'tirarEquipe' : 'darEquipe'].push(route.request().postDataJSON());
    const r = (tirar ? s.tirarEquipe : s.darEquipe) ?? (tirar ? { status: 204 } : { status: 201, corpo: daEquipe('x', 'x') });
    if (r.status === 204) return route.fulfill({ status: 204 });
    return json(route, r.status, r.corpo ?? null);
  });
  return cap;
}

// Trava de seguranca (o livro e imutavel): registrada ANTES de qualquer simulacao, aborta toda escrita em /upp-admins que uma simulacao nao tenha
// interceptado. As rotas registradas depois tem prioridade; o que elas deixarem passar (`fallback`) cai aqui e nunca chega a API.
test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/upp-admins/, (route) => (route.request().method() === 'GET' ? route.fallback() : route.abort('blockedbyclient')));
});

const LISTA_PADRAO = { status: 200, corpo: { itens: [admin('e2e-upp', 'E2E Upp', true), admin('ana-1', 'Ana Lima')] } };

async function abrirTela(page: Page) {
  await page.goto('/upp/administradores');
  await expect(page.getByRole('heading', { level: 1, name: 'Administradores da Upp' })).toBeVisible();
}

const dialogoConceder = (page: Page) => page.getByRole('dialog', { name: 'Conceder acesso' });

async function preencherConcessao(page: Page, v: { id: string; nome: string; motivo: string; tipo?: 'Administrador' | 'Equipe' }) {
  const d = dialogoConceder(page);
  await d.getByLabel('Identificador da pessoa').fill(v.id);
  await d.getByLabel('Nome da pessoa').fill(v.nome);
  await d.getByRole('radio', { name: v.tipo ?? 'Administrador' }).check({ force: true });
  await d.getByLabel('Motivo da concessão').fill(v.motivo);
  return d;
}

test.describe('sem acesso administrativo (conta Upp sem MASTER)', () => {
  test('entrada assinada de pessoa sem concessao: so a tela de sem acesso, com o identificador, sem menu e sem chamar rota da Upp', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const chamadas = observarChamadas(page);
    await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp-sem-master', pessoaNome: 'Pessoa Sem Master E2E' }));
    await expect(page.getByRole('heading', { level: 1, name: 'Sem acesso administrativo' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Seu identificador' })).toHaveText('e2e-upp-sem-master');
    // WCAG 2.4.2: o titulo da aba e o da tela de sem acesso, nao o da rota pedida.
    await expect(page).toHaveTitle('Sem acesso administrativo · Personalizador');
    await expect(page.getByText('Pessoa Sem Master E2E', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Menu principal' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Empresas' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Administradores' })).toHaveCount(0);

    // Qualquer endereco da area Upp (e o catalogo global) mostra a mesma tela e continua sem chamar nada alem da sessao.
    for (const rota of ['/upp/administradores', '/upp/empresas', '/upp/perfis', '/habilidades', '/provedores']) {
      await page.goto(rota);
      await expect(page.getByRole('heading', { level: 1, name: 'Sem acesso administrativo' })).toBeVisible();
    }
    // P1: a API recusa a rota administrativa para a sessao restrita (403), nao so a web esconde.
    const direta = await ctx.request.get(`${URL_WEB}/api/upp-admins`);
    expect(direta.status()).toBe(403);
    const proibidas = chamadas.filter((c) => !/\/api\/auth\/(sessao|entrar)$/.test(c.split(' ')[1]));
    expect(proibidas, `chamadas fora da sessao: ${proibidas.join(', ')}`).toEqual([]);

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/saiu=1/);
    await ctx.close();
  });

  test('entrada sem assinatura: explica que falta a assinatura e nao mostra identificador', async ({ page }) => {
    await simularSessao(page, 'UPP_SEM_ACESSO', { assinada: false, pessoa: { nome: 'Pessoa do Link' } });
    const chamadas = observarChamadas(page);
    await page.goto('/upp/empresas');
    await expect(page.getByRole('heading', { level: 1, name: 'Sem acesso administrativo' })).toBeVisible();
    await expect(page.getByText(/sem assinatura e por isso não pode receber permissão/)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Seu identificador' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Copiar identificador' })).toHaveCount(0);
    expect(chamadas.filter((c) => !c.endsWith('/api/auth/sessao'))).toEqual([]);
  });

  test('papel que o web nao conhece vale como sem acesso (lista positiva)', async ({ page }) => {
    await simularSessao(page, 'PAPEL_NOVO_DO_FUTURO', { assinada: true, pessoa: { id: 'alguem-1', nome: 'Alguém' } });
    const chamadas = observarChamadas(page);
    await page.goto('/upp/administradores');
    await expect(page.getByRole('heading', { level: 1, name: 'Sem acesso administrativo' })).toBeVisible();
    await expect(page.getByRole('complementary', { name: 'Menu principal' })).toHaveCount(0);
    expect(chamadas.filter((c) => !c.endsWith('/api/auth/sessao'))).toEqual([]);
  });
});

test.describe('menu e acesso por papel', () => {
  test('MASTER ve "Administradores" no menu (e nada de Uso de IA, Precos, Auditoria ou Ambiente)', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto('/upp/guias');
    const barra = page.getByRole('complementary', { name: 'Menu principal' });
    await expect(barra.getByRole('link', { name: 'Administradores', exact: true })).toBeVisible();
    for (const cortado of ['Uso de IA', 'Preços e cotação', 'Auditoria', 'Ambiente']) {
      await expect(barra.getByRole('link', { name: cortado, exact: true })).toHaveCount(0);
    }
    await barra.getByRole('link', { name: 'Administradores', exact: true }).click();
    await expect(page).toHaveURL(/\/upp\/administradores$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Administradores da Upp' })).toBeVisible();
    await expect(barra.getByRole('link', { name: 'Administradores', exact: true })).toHaveAttribute('aria-current', 'page');
  });

  test('papel UPP (equipe): o menu so tem Empresas e Guias, e as telas do administrador recusam sem chamar a API', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularSessao(page, 'UPP', { assinada: true, pessoa: { id: 'e2e-upp', nome: 'Teste E2E Upp' } });
    const chamadas = observarChamadas(page);
    await page.goto('/upp/guias');
    const barra = page.getByRole('complementary', { name: 'Menu principal' });
    await expect(barra.getByRole('link', { name: 'Empresas', exact: true })).toBeVisible();
    for (const doMaster of ['Administradores', 'Perfis', 'Uso de IA']) await expect(barra.getByRole('link', { name: doMaster, exact: true })).toHaveCount(0);
    await barra.getByRole('button', { name: /^Menu da conta/ }).click();
    await expect(page.getByRole('group', { name: 'Conta', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /catálogo global/ })).toHaveCount(0);
    for (const rota of ['/upp/administradores', '/upp/perfis', '/upp/perfis/novo', '/habilidades', '/provedores']) {
      await page.goto(rota);
      await expect(page.getByText('Sem permissão', { exact: true }), rota).toBeVisible();
    }
    expect(chamadas.filter((c) => /\/api\/(upp-admins|profiles|skills|providers)/.test(c))).toEqual([]);
  });

  test('papel UPP na empresa: so as abas "Dados da empresa", ja aberta, "Agentes", "Bases" e "Produtos e serviços"; sem criar, liberar, webhook nem falhas', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularSessao(page, 'UPP', { assinada: true, pessoa: { id: 'e2e-upp', nome: 'Teste E2E Upp' } });
    const chamadas = observarChamadas(page);
    await page.goto('/upp/empresas');
    await expect(page.getByRole('table', { name: 'Empresas' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova empresa' })).toHaveCount(0);
    await page.goto(`/upp/empresas/${COMPANY.alfa}`);
    await expect(page.getByRole('tab')).toHaveText(['Dados da empresa', 'Agentes', 'Bases', 'Produtos e serviços']);
    await expect(page.getByRole('tab', { name: 'Dados da empresa' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Razão social')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Acesso liberado' })).toHaveCount(0);
    expect(chamadas.filter((c) => /agent-webhooks|failed-messages/.test(c))).toEqual([]);

    // A conta da propria Upp nao tem nada para a equipe: sem aba e sem chamar os dados dela (a API recusaria).
    chamadas.length = 0;
    await page.goto(`/upp/empresas/${COMPANY.upp}`);
    await expect(page.getByText('Empresa master', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    expect(chamadas.filter((c) => c.endsWith('/empresa'))).toEqual([]);
  });
});

test.describe('tela /upp/administradores (MASTER)', () => {
  test('leitura real: lista a pessoa logada com "Você", mostra o historico permanente e o aviso', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrirTela(page);
    const vigentes = page.getByRole('table', { name: 'Quem tem acesso à área da Upp' });
    const linha = vigentes.getByRole('row').filter({ hasText: 'e2e-upp' });
    await expect(linha).toContainText('E2E Upp');
    await expect(linha).toContainText('Você');
    await expect(page.getByRole('table', { name: /Histórico de concessões e revogações/ })).toBeVisible();
    await expect(page.getByText('O histórico é permanente')).toBeVisible();
  });

  test('carregando, lista vazia e erro 503 com "Tentar de novo"', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    let falhar = true; // o modo estrito do React em desenvolvimento repete a primeira carga: nao conte chamadas, troque um estado
    await simularApi(page, {
      lista: () => (falhar ? { status: 503, corpo: { codigo: 'SESSAO_INDISPONIVEL', mensagem: 'Servico indisponivel.' } } : { status: 200, corpo: { itens: [] } }),
    });
    await abrirTela(page);
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar os administradores' })).toBeVisible();
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).first().click();
    await expect(page.getByText('Nenhum administrador no momento')).toBeVisible();
    await expect(page.getByText('Nada registrado ainda')).toBeVisible();
  });

  test('403 ao carregar: mostra "Sem permissão" sem oferecer conceder', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, { lista: { status: 403, corpo: { codigo: 'ACESSO_NEGADO', mensagem: 'Acesso negado.' } } });
    await page.goto('/upp/administradores');
    await expect(page.getByText('Sem permissão', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conceder acesso' })).toHaveCount(0);
  });

  test('durante a recarga do historico, "Carregar mais" fica desligado (o cursor na tela e velho)', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const pagina = { itens: [registro('CONCEDER', 'ana-1', 'entrou no suporte', 11)], proximoCursor: '41' };
    await simularApi(page, { lista: LISTA_PADRAO, historico: () => ({ status: 200, corpo: pagina }) });
    let soltar: () => void = () => undefined;
    let segurar = false;
    await page.route(/\/api\/upp-admins\/history/, async (route) => {
      if (segurar) await new Promise<void>((r) => { soltar = r; });
      return route.fallback();
    });
    await abrirTela(page);
    const mais = page.getByRole('button', { name: 'Carregar mais' });
    await expect(mais).toBeEnabled();
    segurar = true;
    await page.getByRole('button', { name: 'Recarregar' }).first().click();
    await expect(mais).toBeDisabled();
    segurar = false;
    await expect.poll(() => { soltar(); return mais.isEnabled(); }).toBe(true);
  });

  test('historico paginado: "Carregar mais" envia o cursor da API, acrescenta e some no fim; erro da segunda pagina nao apaga a primeira', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    let falhar = true;
    const cap = await simularApi(page, {
      lista: LISTA_PADRAO,
      historico: (cursor) => {
        if (!cursor) return { status: 200, corpo: { itens: [registro('REVOGAR', 'bia-9', 'saiu da equipe', 12), registro('CONCEDER', 'ana-1', 'entrou no suporte', 11)], proximoCursor: '41' } };
        if (falhar) {
          falhar = false;
          return { status: 503, corpo: { codigo: 'INDISPONIVEL', mensagem: 'Servico indisponivel.' } };
        }
        return { status: 200, corpo: { itens: [registro('CONCEDER', 'e2e-upp', 'primeira concessao', 3)], proximoCursor: null } };
      },
    });
    await abrirTela(page);
    const historico = page.getByRole('table', { name: /Histórico de concessões e revogações/ });
    await expect(historico.getByRole('row')).toHaveCount(3); // cabecalho + 2
    await expect(historico).toContainText('saiu da equipe');
    await expect(historico).toContainText('Acesso revogado');
    const mais = page.getByRole('button', { name: 'Carregar mais' });
    await mais.click();
    await expect(page.getByText('Não foi possível carregar mais registros')).toBeVisible();
    await expect(historico).toContainText('saiu da equipe');
    await mais.click();
    await expect(historico).toContainText('primeira concessao');
    await expect(historico.getByRole('row')).toHaveCount(4);
    await expect(mais).toHaveCount(0);
    expect(cap.cursores.filter((c) => c !== null)).toEqual(['41', '41']);
  });

  test('conceder: aviso do motivo visivel, validacao no formulario sem chamar a API, corpo so com os tres campos, lista recarregada', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    let concedido = false;
    const cap = await simularApi(page, {
      lista: () => ({ status: 200, corpo: { itens: concedido ? [admin('e2e-upp', 'E2E Upp', true), admin('nova-pessoa', 'Nova Pessoa')] : [admin('e2e-upp', 'E2E Upp', true)] } }),
      conceder: { status: 201, corpo: admin('nova-pessoa', 'Nova Pessoa') },
    });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Conceder acesso' }).click();
    const d = dialogoConceder(page);
    await expect(d).toBeVisible();
    // Aviso do campo motivo: registro permanente, sem dado sensivel.
    await expect(d.getByText('O motivo fica registrado para sempre')).toBeVisible();
    await expect(d.getByText(/Não escreva dado sensível: saúde, motivo disciplinar/)).toBeVisible();

    // Rotulo com 2 caracteres, identificador com espaco e motivo curto: nada e enviado.
    await preencherConcessao(page, { id: 'com espaco', nome: 'Ab', motivo: 'ok' });
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(d.getByText('Cole o identificador que a pessoa enviou')).toBeVisible();
    await expect(d.getByText('Use de 3 a 80 caracteres.')).toBeVisible();
    await expect(d.getByText('Explique em 3 a 500 caracteres.')).toBeVisible();
    expect(cap.corpos.conceder).toEqual([]);

    await preencherConcessao(page, { id: 'nova-pessoa', nome: 'Nova Pessoa', motivo: '  Nova pessoa na equipe de suporte  ' });
    concedido = true;
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByText('Acesso de administrador concedido a Nova Pessoa (nova-pessoa).')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Quem tem acesso à área da Upp' })).toContainText('Nova Pessoa');
    expect(cap.corpos.conceder).toEqual([{ pessoaId: 'nova-pessoa', pessoaRotulo: 'Nova Pessoa', motivo: 'Nova pessoa na equipe de suporte' }]);
  });

  test('revogar: confirmacao com motivo obrigatorio e aviso; cancelar nao envia; confirmar envia pessoaId e motivo', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const cap = await simularApi(page, { lista: LISTA_PADRAO });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' }).click();
    const d = page.getByRole('dialog', { name: 'Revogar o acesso de Ana Lima (ana-1)?' });
    await expect(d).toBeVisible();
    await expect(d.getByText('O motivo fica registrado para sempre')).toBeVisible();
    await d.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(d.getByText('Explique em 3 a 500 caracteres.')).toBeVisible();
    expect(cap.corpos.revogar).toEqual([]);
    await d.getByRole('button', { name: 'Cancelar' }).click();
    await expect(d).toHaveCount(0);
    expect(cap.corpos.revogar).toEqual([]);

    await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' }).click();
    await d.getByLabel('Motivo da revogação').fill('Saiu da equipe de suporte');
    await d.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(d).toHaveCount(0);
    await expect(page.getByText('Acesso de Ana Lima (ana-1) revogado.')).toBeVisible();
    expect(cap.corpos.revogar).toEqual([{ pessoaId: 'ana-1', motivo: 'Saiu da equipe de suporte' }]);
  });

  test('a lista diz o acesso de cada pessoa, e o titulo conta administradores e equipe separados', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, {
      lista: { status: 200, corpo: { itens: [admin('e2e-upp', 'E2E Upp', true), admin('ana-1', 'Ana Lima'), daEquipe('edu-1', 'Edu Reis')] } },
      historico: () => ({ status: 200, corpo: { itens: [registro('REVOGAR', 'edu-1', 'trocou de area', 12, 'UPP'), registro('CONCEDER', 'ana-1', 'entrou no suporte', 11)], proximoCursor: null } }),
    });
    await abrirTela(page);
    const vigentes = page.getByRole('table', { name: 'Quem tem acesso à área da Upp' });
    await expect(vigentes.getByRole('row').filter({ hasText: 'ana-1' }).getByText('Administrador', { exact: true })).toBeVisible();
    await expect(vigentes.getByRole('row').filter({ hasText: 'edu-1' }).getByText('Equipe', { exact: true })).toBeVisible();
    await expect(page.getByText('2 administradores e 1 pessoa da equipe', { exact: true })).toBeVisible();
    const historico = page.getByRole('table', { name: /Histórico de concessões e revogações/ });
    await expect(historico.getByRole('row').filter({ hasText: 'trocou de area' }).getByText('Equipe', { exact: true })).toBeVisible();
    await expect(historico.getByRole('row').filter({ hasText: 'entrou no suporte' }).getByText('Administrador', { exact: true })).toBeVisible();
  });

  test('dar acesso de equipe: escolher o acesso e obrigatorio, vai so para a rota da equipe e o aviso diz qual acesso foi dado', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const cap = await simularApi(page, { lista: LISTA_PADRAO, darEquipe: { status: 201, corpo: daEquipe('edu-1', 'Edu Reis') } });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Conceder acesso' }).click();
    const d = dialogoConceder(page);
    // Nada vem marcado: dar o acesso maior sem querer e o erro mais caro desta tela.
    for (const tipo of ['Administrador', 'Equipe']) await expect(d.getByRole('radio', { name: tipo })).not.toBeChecked();
    await d.getByLabel('Identificador da pessoa').fill('edu-1');
    await d.getByLabel('Nome da pessoa').fill('Edu Reis');
    await d.getByLabel('Motivo da concessão').fill('Entrada no suporte');
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(d.getByText('Escolha o acesso que a pessoa vai ter.')).toBeVisible();
    await expect(d.getByRole('radio', { name: 'Equipe' })).toBeFocused();
    expect(cap.corpos).toMatchObject({ conceder: [], darEquipe: [] });
    await d.getByRole('radio', { name: 'Equipe' }).check({ force: true });
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(page.getByText('Acesso de equipe concedido a Edu Reis (edu-1).')).toBeVisible();
    expect(cap.corpos).toEqual({ conceder: [], revogar: [], darEquipe: [{ pessoaId: 'edu-1', pessoaRotulo: 'Edu Reis', motivo: 'Entrada no suporte' }], tirarEquipe: [] });
  });

  test('tirar o acesso de equipe: a confirmacao fala de equipe e vai so para a rota da equipe', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const cap = await simularApi(page, { lista: { status: 200, corpo: { itens: [admin('e2e-upp', 'E2E Upp', true), daEquipe('edu-1', 'Edu Reis')] } } });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Revogar o acesso de Edu Reis (edu-1)' }).click();
    const d = page.getByRole('dialog', { name: 'Revogar o acesso de Edu Reis (edu-1)?' });
    await expect(d.getByText(/perde o acesso de equipe e a sessão dela termina/)).toBeVisible();
    await d.getByLabel('Motivo da revogação').fill('Saiu da equipe');
    await d.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(page.getByText('Acesso de Edu Reis (edu-1) revogado.')).toBeVisible();
    expect(cap.corpos).toEqual({ conceder: [], revogar: [], darEquipe: [], tirarEquipe: [{ pessoaId: 'edu-1', motivo: 'Saiu da equipe' }] });
  });

  test('recusas do acesso de equipe: cada 409 tem a sua mensagem e recarrega a lista', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const cap = await simularApi(page, {
      lista: { status: 200, corpo: { itens: [admin('e2e-upp', 'E2E Upp', true), daEquipe('edu-1', 'Edu Reis')] } },
      conceder: { status: 409, corpo: { codigo: 'EQUIPE_JA_CONCEDIDA', mensagem: 'Texto bruto.' } },
      darEquipe: { status: 409, corpo: { codigo: 'MASTER_JA_CONCEDIDO', mensagem: 'Texto bruto.' } },
      tirarEquipe: { status: 409, corpo: { codigo: 'EQUIPE_NAO_CONCEDIDA', mensagem: 'Texto bruto.' } },
    });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Conceder acesso' }).click();
    const d = await preencherConcessao(page, { id: 'edu-1', nome: 'Edu Reis', motivo: 'Teste de recusa' });
    let antes = cap.listagens;
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(d.getByText('Esta pessoa já tem o acesso de equipe. Para trocar, revogue o acesso dela antes. A lista foi atualizada.')).toBeVisible();
    await expect.poll(() => cap.listagens).toBeGreaterThan(antes);
    await expect(d.locator('[data-falha]')).toBeFocused(); // o foco no aviso rola a janela: clicar antes disso erra o alvo
    await d.getByRole('radio', { name: 'Equipe' }).check({ force: true });
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(d.getByText('Esta pessoa já é administradora. A lista foi atualizada.')).toBeVisible();
    await d.getByRole('button', { name: 'Cancelar' }).click();

    await page.getByRole('button', { name: 'Revogar o acesso de Edu Reis (edu-1)' }).click();
    const r = page.getByRole('dialog', { name: 'Revogar o acesso de Edu Reis (edu-1)?' });
    await r.getByLabel('Motivo da revogação').fill('Teste de recusa');
    antes = cap.listagens;
    await r.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(r.getByText('Esta pessoa não tem mais o acesso de equipe. A lista foi atualizada.')).toBeVisible();
    await expect.poll(() => cap.listagens).toBeGreaterThan(antes);
  });

  test('revogar o proprio acesso avisa que a sessao termina', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, { lista: LISTA_PADRAO });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Revogar o acesso de E2E Upp (e2e-upp)' }).click();
    const d = page.getByRole('dialog', { name: 'Revogar o seu próprio acesso?' });
    await expect(d).toBeVisible();
    await expect(d.getByText(/esta sessão termina/)).toBeVisible();
  });

  const RECUSAS_REVOGAR: Array<[string, number, string, RegExp, boolean]> = [
    ['409 MASTER_NAO_CONCEDIDO', 409, 'MASTER_NAO_CONCEDIDO', /não é mais administradora/, true],
    ['409 ULTIMO_MASTER', 409, 'ULTIMO_MASTER', /última pessoa administradora.*nada foi alterado/, false],
    ['403 RESPONSAVEL_NAO_MASTER', 403, 'RESPONSAVEL_NAO_MASTER', /não permite esta alteração/, false],
    ['429 MUITAS_REVOGACOES', 429, 'MUITAS_REVOGACOES', /3 revogações de outros administradores por hora.*chegar a 1 hora/, false],
    ['429 MUITAS_REQUISICOES', 429, 'MUITAS_REQUISICOES', /Muitas tentativas em pouco tempo/, false],
    ['503 indisponivel', 503, 'INDISPONIVEL', /serviço está indisponível/, false],
    ['503 LIVRO_OCUPADO', 503, 'LIVRO_OCUPADO', /serviço está indisponível/, false],
    ['400 LIVRO_DADOS_INVALIDOS', 400, 'LIVRO_DADOS_INVALIDOS', /Texto bruto da API\./, false],
  ];
  for (const [nome, status, codigo, texto, recarrega] of RECUSAS_REVOGAR) {
    test(`revogar recusado (${nome}): mensagem propria, modal aberto e ${recarrega ? 'lista recarregada' : 'nada muda'}`, async ({ page, context }) => {
      await entrarComo(context, 'upp');
      const cap = await simularApi(page, { lista: LISTA_PADRAO, revogar: { status, corpo: { codigo, mensagem: 'Texto bruto da API.' } } });
      await abrirTela(page);
      await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' }).click();
      const d = page.getByRole('dialog', { name: 'Revogar o acesso de Ana Lima (ana-1)?' });
      const antes = cap.listagens; // depois de a lista (e a repeticao da carga do modo estrito) ter chegado
      await d.getByLabel('Motivo da revogação').fill('Teste de recusa');
      await d.getByRole('button', { name: 'Revogar acesso' }).click();
      await expect(d.getByRole('alert').or(d.getByText(texto)).first()).toBeVisible();
      await expect(d.getByText(texto)).toBeVisible();
      await expect(d).toBeVisible();
      if (recarrega) await expect.poll(() => cap.listagens).toBeGreaterThan(antes);
      else expect(cap.listagens).toBe(antes);
      // O formulario fica preenchido para nova tentativa.
      await expect(d.getByLabel('Motivo da revogação')).toHaveValue('Teste de recusa');
    });
  }

  test('conceder recusado: 409 MASTER_JA_CONCEDIDO recarrega a lista; 400 de campo aparece junto do campo; 429 e 503 mantem o formulario', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const respostas = [
      { status: 409, corpo: { codigo: 'MASTER_JA_CONCEDIDO', mensagem: 'Texto bruto.' } },
      { status: 400, corpo: { codigo: 'PESSOA_ID_RESERVADO', mensagem: 'Reservado.', campos: [{ campo: 'pessoaId', mensagem: 'Identificador reservado.' }] } },
      { status: 429, corpo: { codigo: 'MUITAS_REQUISICOES', mensagem: 'Muitas.' } },
      { status: 503, corpo: { codigo: 'INDISPONIVEL', mensagem: 'Fora.' } },
    ];
    let i = 0;
    const cap = await simularApi(page, { lista: LISTA_PADRAO });
    await page.route(/\/api\/upp-admins$/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      const r = respostas[i++];
      return json(route, r.status, r.corpo);
    });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Conceder acesso' }).click();
    const d = await preencherConcessao(page, { id: 'ana-1', nome: 'Ana Lima', motivo: 'Teste de recusa' });
    const enviar = d.getByRole('button', { name: 'Conceder acesso' });
    const antes = cap.listagens;
    await enviar.click();
    await expect(d.getByText('Esta pessoa já é administradora. A lista foi atualizada.')).toBeVisible();
    await expect.poll(() => cap.listagens).toBeGreaterThan(antes);
    await enviar.click();
    await expect(d.getByText('Identificador reservado.')).toBeVisible();
    await enviar.click();
    await expect(d.getByText(/Muitas tentativas em pouco tempo/)).toBeVisible();
    await enviar.click();
    await expect(d.getByText(/serviço está indisponível/)).toBeVisible();
    await expect(d.getByLabel('Identificador da pessoa')).toHaveValue('ana-1');
  });

  test('sessao encerrada durante a escrita (401) mostra o aviso de sessao expirada', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, { lista: LISTA_PADRAO, revogar: { status: 401, corpo: { codigo: 'NAO_AUTENTICADO', mensagem: 'Sessao invalida.' } } });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' }).click();
    const d = page.getByRole('dialog', { name: 'Revogar o acesso de Ana Lima (ana-1)?' });
    await d.getByLabel('Motivo da revogação').fill('Teste de sessao');
    await d.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(page.getByRole('dialog', { name: 'Sua sessão terminou' })).toBeVisible();
  });
});

test.describe('PortaEntrada: troca de sessao em vigor', () => {
  // A conta Upp nunca entra sem assinatura (item 98): a web envia o link a API, que recusa; a tela e "Acesso indisponível".
  const semAssinatura = () => `/entrar?company=${COMPANY.upp}`;
  const outraPessoa = () => linkDeEntrada('upp', { pessoaId: 'e2e-upp-sem-master', pessoaNome: 'Pessoa Sem Master E2E' });

  test('MASTER abre um link sem assinatura: a API recusa, "Acesso indisponível" e a sessao continua', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const chamadas = observarChamadas(page);
    await page.goto(semAssinatura());
    await expect(page.getByRole('heading', { level: 1, name: 'Acesso indisponível' })).toBeVisible();
    expect(page.url()).not.toMatch(/company=/);
    expect(chamadas).toEqual(['GET /api/auth/sessao', 'POST /api/auth/entrar']);
    await page.goto('/upp/empresas');
    await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
  });

  test('"Trocar de sessão" so entra depois de confirmar (a chamada de entrada e interceptada)', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const corpos: Array<Record<string, unknown>> = [];
    await page.route(/\/api\/auth\/entrar$/, (route) => {
      corpos.push(route.request().postDataJSON());
      return json(route, 200, { conta: CONTA_UPP, pessoa: null });
    });
    await page.goto(outraPessoa());
    await expect(page.getByRole('heading', { level: 1, name: 'Trocar de pessoa?' })).toBeVisible();
    expect(corpos).toEqual([]);
    await page.getByRole('button', { name: 'Trocar de sessão' }).click();
    await expect.poll(() => corpos.length).toBe(1);
    expect(corpos[0]).toMatchObject({ company: COMPANY.upp, pessoaId: 'e2e-upp-sem-master' });
  });

  test('link assinado da mesma pessoa MASTER entra direto, sem pergunta', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' }));
    await expect(page).toHaveURL(/\/upp\/empresas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
  });

  test('link assinado de OUTRA pessoa sobre uma sessao assinada pergunta antes de trocar', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const link = linkDeEntrada('upp', { pessoaId: 'e2e-upp-sem-master', pessoaNome: 'Pessoa Sem Master E2E' });
    await page.goto(link);
    await expect(page.getByRole('heading', { level: 1, name: 'Trocar de pessoa?' })).toBeVisible();
    await page.getByRole('button', { name: /^Continuar em / }).click();
    await expect(page).toHaveURL(/\/upp\/empresas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Empresas' })).toBeVisible();
  });
});

test.describe('PortaEntrada: falha fechada na conferencia da sessao (SEC-W1)', () => {
  const link = () => linkDeEntrada('upp', { pessoaId: 'e2e-upp-sem-master', pessoaNome: 'Pessoa Sem Master E2E' });
  const FALHAS: Array<[string, (route: Route) => Promise<void>]> = [
    ['503 SESSAO_INDISPONIVEL', (route) => erro(route, 503, 'SESSAO_INDISPONIVEL')],
    ['429 MUITAS_REQUISICOES', (route) => erro(route, 429, 'MUITAS_REQUISICOES')],
    ['queda de rede', (route) => route.abort('connectionreset')],
  ];
  for (const [nome, falhar] of FALHAS) {
    test(`GET /auth/sessao com ${nome}: nenhum POST /auth/entrar; "Tentar de novo" refaz a conferencia e a pergunta aparece`, async ({ page, context }) => {
      await entrarComo(context, 'upp');
      const posts: string[] = [];
      await page.route(/\/api\/auth\/entrar$/, (route) => {
        posts.push('POST');
        return route.abort('blockedbyclient'); // trava: nada de entrada de verdade neste teste
      });
      const quebrada = (route: Route) => falhar(route);
      await page.route(/\/api\/auth\/sessao$/, quebrada);
      await page.goto(link());
      await expect(page.getByRole('heading', { level: 1, name: 'Não foi possível conectar' })).toBeVisible();
      expect(posts).toEqual([]);
      // SEC-W4: com ou sem erro, o endereco nao guarda parametros do link.
      expect(page.url()).not.toMatch(/company=|sig=|nonce=/);
      await page.unroute(/\/api\/auth\/sessao$/, quebrada);
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Trocar de pessoa?' })).toBeVisible();
      expect(posts).toEqual([]);
    });
  }

  test('401 na conferencia (sem sessao) segue direto para a entrada', async ({ page }) => {
    const corpos: unknown[] = [];
    await page.route(/\/api\/auth\/sessao$/, (route) => erro(route, 401, 'NAO_AUTENTICADO'));
    await page.route(/\/api\/auth\/entrar$/, (route) => {
      corpos.push(route.request().postDataJSON());
      return json(route, 200, { conta: CONTA_UPP, pessoa: null });
    });
    await page.goto(link());
    await expect.poll(() => corpos.length).toBe(1);
  });

  test('estado "trocar": URL sem parametros do link e foco na acao segura (continuar)', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await page.goto(link());
    const continuar = page.getByRole('button', { name: /^Continuar em / });
    await expect(continuar).toBeFocused(); // WCAG 2.4.3
    expect(page.url()).not.toMatch(/company=|sig=|nonce=|exp=/);
    expect(new URL(page.url()).search).toBe('');
  });
});

test.describe('PortaEntrada: a pergunta "Trocar de pessoa?" vale so na conta Upp', () => {
  test('duas pessoas da mesma conta cliente entram direto, sem pergunta', async ({ page }) => {
    await page.goto(linkDeEntrada('alfa', { pessoaId: 'cliente-a1', pessoaNome: 'Pessoa Um' }));
    await expect(page).toHaveURL(/\/agentes$/);
    await page.goto(linkDeEntrada('alfa', { pessoaId: 'cliente-b2', pessoaNome: 'Pessoa Dois' }));
    await expect(page).toHaveURL(/\/agentes$/);
    await expect(page.getByRole('heading', { name: /^Trocar/ })).toHaveCount(0);
  });
});

test.describe('PortaEntrada: papel UPP', () => {
  test('sessao UPP (nao so MASTER) abrindo link assinado de outra pessoa tambem recebe a pergunta', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularSessao(page, 'UPP', { assinada: true, pessoa: { id: 'e2e-upp', nome: 'Teste E2E Upp' } });
    await page.route(/\/api\/auth\/entrar$/, (route) => route.abort('blockedbyclient'));
    await page.goto(linkDeEntrada('upp', { pessoaId: 'e2e-upp-sem-master', pessoaNome: 'Pessoa Sem Master E2E' }));
    await expect(page.getByRole('heading', { level: 1, name: 'Trocar de pessoa?' })).toBeVisible();
  });
});

test.describe('entrada sem assinatura na conta Upp (sempre recusada, com ENTRADA_SEM_ASSINATURA ligada ou nao)', () => {
  test('?company=<upp> sem assinatura: a API recusa e a tela e "Acesso indisponível"', async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const chamadas = observarChamadas(page);
    await page.goto(`/entrar?company=${COMPANY.upp}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Acesso indisponível' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Seu identificador' })).toHaveCount(0);
    expect(chamadas).toEqual(['GET /api/auth/sessao', 'POST /api/auth/entrar']);
    // Pela metade (com exp e nonce, sem sig) nem sai da tela.
    chamadas.length = 0;
    await page.goto(`/entrar?company=${COMPANY.upp}&exp=1&nonce=${'n'.repeat(22)}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Acesso indisponível' })).toBeVisible();
    expect(chamadas).toEqual([]);
    await ctx.close();
  });
});

test.describe('tela /upp/administradores: identificacao, acessibilidade e carregamento', () => {
  test('dois administradores com o mesmo nome: o modal, o botao e o aviso mostram o identificador da linha clicada (SEC-W2)', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const cap = await simularApi(page, { lista: { status: 200, corpo: { itens: [admin('e2e-upp', 'E2E Upp', true), admin('ana-1', 'Ana Lima'), admin('ana-2', 'Ana Lima')] } } });
    await abrirTela(page);
    await expect(page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' })).toBeVisible();
    await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-2)' }).click();
    const d = page.getByRole('dialog', { name: 'Revogar o acesso de Ana Lima (ana-2)?' });
    await expect(d).toBeVisible();
    await expect(d.getByText('Identificador: ana-2.')).toBeVisible();
    await d.getByLabel('Motivo da revogação').fill('Teste de homonimo');
    await d.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(page.getByText('Acesso de Ana Lima (ana-2) revogado.')).toBeVisible();
    expect(cap.corpos.revogar).toEqual([{ pessoaId: 'ana-2', motivo: 'Teste de homonimo' }]);
  });

  test('aviso do motivo: visivel, ligado ao campo por aria-describedby e sem role=alert ao abrir', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, { lista: LISTA_PADRAO });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Conceder acesso' }).click();
    const d = dialogoConceder(page);
    const aviso = d.getByText('O motivo fica registrado para sempre');
    await expect(aviso).toBeVisible();
    await expect(d.getByRole('alert')).toHaveCount(0);
    const campo = d.getByLabel('Motivo da concessão');
    const ids = ((await campo.getAttribute('aria-describedby')) ?? '').split(' ');
    const texto = await Promise.all(ids.map((id) => page.locator(`[id="${id}"]`).innerText().catch(() => '')));
    expect(texto.join(' ')).toContain('Não escreva dado sensível');
  });

  test('foco: apos validacao vai ao primeiro campo invalido; apos 409 vai ao primeiro campo; apos revogar vai ao titulo', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, { lista: LISTA_PADRAO, conceder: { status: 409, corpo: { codigo: 'MASTER_JA_CONCEDIDO', mensagem: 'x' } } });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Conceder acesso' }).click();
    const d = dialogoConceder(page);
    await d.getByRole('button', { name: 'Conceder acesso' }).click(); // formulario vazio
    await expect(d.getByLabel('Identificador da pessoa')).toBeFocused();
    await preencherConcessao(page, { id: 'ana-1', nome: 'Ana Lima', motivo: 'Teste de foco' });
    await d.getByRole('button', { name: 'Conceder acesso' }).click();
    await expect(d.getByText('Esta pessoa já é administradora.')).toBeVisible();
    // Sem campo invalido, o foco vai ao bloco de erro do topo (nao fica no body).
    await expect.poll(() => page.evaluate(() => document.activeElement?.hasAttribute('data-falha') ?? false)).toBe(true);
    await d.getByRole('button', { name: 'Cancelar' }).click();

    await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' }).click();
    const r = page.getByRole('dialog', { name: 'Revogar o acesso de Ana Lima (ana-1)?' });
    await r.getByLabel('Motivo da revogação').fill('Teste de foco');
    await r.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(r).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Administradores da Upp' })).toBeFocused();
  });

  test('resultado incerto (500 e queda de rede): recarrega a lista e manda conferir', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    const cap = await simularApi(page, { lista: LISTA_PADRAO, revogar: { status: 500, corpo: { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno.' } } });
    await abrirTela(page);
    await page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' }).click();
    const d = page.getByRole('dialog', { name: 'Revogar o acesso de Ana Lima (ana-1)?' });
    await d.getByLabel('Motivo da revogação').fill('Teste de resultado incerto');
    const antes = cap.listagens;
    await d.getByRole('button', { name: 'Revogar acesso' }).click();
    await expect(d.getByText('Confira na lista se a alteração foi feita.')).toBeVisible();
    await expect.poll(() => cap.listagens).toBeGreaterThan(antes);
  });

  test('carregando: a tabela fica ocupada ate a API responder', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolve) => (liberar = resolve));
    await page.route(/\/api\/upp-admins(\?.*)?$/, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      await portao;
      return json(route, 200, LISTA_PADRAO.corpo);
    });
    await page.goto('/upp/administradores');
    await expect(page.locator('table[aria-busy="true"]').first()).toBeVisible();
    liberar();
    await expect(page.getByRole('table', { name: 'Quem tem acesso à área da Upp' })).toContainText('Ana Lima');
  });

  test('320px: o botao Revogar continua ao alcance quando a tabela rola para o lado', async ({ page, context }) => {
    await entrarComo(context, 'upp');
    await simularApi(page, { lista: LISTA_PADRAO });
    await page.setViewportSize({ width: 320, height: 800 });
    await abrirTela(page);
    await expect(page.getByRole('button', { name: 'Revogar o acesso de Ana Lima (ana-1)' })).toBeInViewport();
  });
});
