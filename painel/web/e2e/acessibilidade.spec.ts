// Acessibilidade automática (axe-core) nas telas principais do painel, mais um teste de teclado do fluxo "criar agente até a janela de publicar".
// Regra do teste: violação "critical" ou "serious" REPROVA; as demais ("moderate" e "minor") não reprovam e vão para um relatório anexado
// ao teste (anexo "axe-<tela>" no relatório HTML, em JSON legível). O resultado é o mesmo em toda execução: o axe lê só a árvore da tela.
// O que o axe NÃO prova: ordem de leitura, texto alternativo bom, foco visível "bonito", nada que dependa de julgamento. Por isso há o teste de teclado.
// Sem IA paga (motor em demonstração) e sem envio real: o agente criado aqui é arquivado no fim (nunca apagado).
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, criarAgenteRascunho, definirHorarioEquipe, entrarComo, garantirEmpresaPublicada, limparSobrasE2E, sufixo, acessoLiberado, type ClienteApi } from './ajudantes';

/** WCAG 2.0, 2.1 e 2.2 níveis A e AA, mais as boas práticas do axe (estas só entram no relatório: o impacto delas é "moderate" ou "minor"). */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const IMPACTOS_QUE_REPROVAM = new Set(['critical', 'serious']);

interface Achado {
  tela: string;
  regra: string;
  impacto: string;
  descricao: string;
  ajuda: string;
  elementos: Array<{ seletor: string; trecho: string; resumo: string }>;
}

/** Um problema agrupado: a mesma regra no mesmo elemento, em quantas telas aparecer (o menu e o aviso do painel se repetem em todas). */
interface Grupo {
  regra: string;
  impacto: string;
  descricao: string;
  ajuda: string;
  seletor: string;
  trecho: string;
  telas: string[];
}

function agrupar(achados: Achado[]): Grupo[] {
  const mapa = new Map<string, Grupo>();
  for (const a of achados) {
    for (const e of a.elementos) {
      const chave = `${a.regra}|${e.seletor}`;
      const g = mapa.get(chave) ?? { regra: a.regra, impacto: a.impacto, descricao: a.descricao, ajuda: a.ajuda, seletor: e.seletor, trecho: e.trecho, telas: [] };
      if (!g.telas.includes(a.tela)) g.telas.push(a.tela);
      mapa.set(chave, g);
    }
  }
  return [...mapa.values()].sort((x, y) => x.regra.localeCompare(y.regra) || x.seletor.localeCompare(y.seletor));
}

const texto = (g: Grupo) => `[${g.impacto}] ${g.regra}: ${g.descricao}\n    elemento: ${g.seletor}\n    trecho:   ${g.trecho}\n    telas:    ${g.telas.join(', ')}\n    ${g.ajuda}`;

/**
 * Espera a tela parar: nada carregando e nenhuma animação em curso. Medir no meio da animação de abertura de uma janela (ainda transparente)
 * faz o axe ler cores misturadas com o fundo e acusar contraste que não existe. Animações infinitas (ex.: carregando) não contam.
 */
async function telaParada(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.u-skeleton, [aria-busy="true"]')).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && x.effect?.getComputedTiming().iterations !== Infinity).length), { message: 'animações em curso' })
    .toBe(0);
}

/** Junta o que o axe achou em várias telas de um mesmo teste: reprova no fim, uma vez, listando tudo (e não só a primeira tela). */
class Auditoria {
  readonly bloqueantes: Achado[] = [];
  readonly outras: Achado[] = [];
  constructor(private readonly page: Page, private readonly info: TestInfo) {}

  /** Passa o axe na tela como está agora. `dentro` limita a análise a um trecho (ex.: a janela aberta). */
  async tela(nome: string, dentro?: Locator): Promise<void> {
    await expect(this.page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
    await telaParada(this.page);
    let axe = new AxeBuilder({ page: this.page }).withTags(TAGS);
    if (dentro) axe = axe.include(await dentro.evaluate((el) => (el.id ? `#${CSS.escape(el.id)}` : el.tagName.toLowerCase() + (el.getAttribute('role') ? `[role="${el.getAttribute('role')}"]` : ''))));
    const r = await axe.analyze();
    const achados: Achado[] = r.violations.map((v) => ({
      tela: nome,
      regra: v.id,
      impacto: v.impact ?? 'minor',
      descricao: v.help,
      ajuda: v.helpUrl,
      elementos: v.nodes.map((n) => ({ seletor: n.target.join(' '), trecho: n.html.slice(0, 160), resumo: (n.failureSummary ?? '').split('\n').slice(0, 3).join(' ') })),
    }));
    const [graves, leves] = [achados.filter((a) => IMPACTOS_QUE_REPROVAM.has(a.impacto)), achados.filter((a) => !IMPACTOS_QUE_REPROVAM.has(a.impacto))];
    this.bloqueantes.push(...graves);
    this.outras.push(...leves);
    // Relatório anexado ao teste: as que NÃO reprovam (e as que reprovam, marcadas), por tela.
    await this.info.attach(`axe-${nome}`, { body: JSON.stringify({ tela: nome, reprovam: graves, naoReprovam: leves, regrasVerificadas: r.passes.length }, null, 2), contentType: 'application/json' });
  }

  /** Chamar no fim do teste. */
  async fechar(): Promise<void> {
    await this.info.attach('axe-resumo-nao-reprovam', {
      body: this.outras.length ? agrupar(this.outras).map(texto).join('\n\n') : 'Nenhuma violação leve (moderate/minor) encontrada.',
      contentType: 'text/plain',
    });
    expect(agrupar(this.bloqueantes).map(texto).join('\n\n'), 'violações critical/serious do axe').toBe('');
  }
}

const etapas = (page: Page) => page.getByRole('navigation', { name: 'Etapas do agente' }).getByRole('button');

let api: ClienteApi;
let agenteId: string | undefined;
let nomeDoAgente = '';
let temAcesso = false;

test.describe('axe: telas principais (conta de cliente)', () => {
  test.beforeAll(async () => {
    api = await clienteApi('alfa');
    await limparSobrasE2E(api);
    await garantirEmpresaPublicada(api); // publicar o agente exige a empresa publicada (EMP-5)
    temAcesso = await acessoLiberado(api);
  });
  test.afterAll(async () => {
    await arquivarAgente(api, agenteId);
    await limparSobrasE2E(api);
  });
  test.beforeEach(async ({ context, page }) => {
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('lista de agentes e catálogo', async ({ page }, info) => {
    test.skip(!temAcesso, 'A Demo Alfa não tem o acesso liberado.');
    const a = new Auditoria(page, info);
    await page.goto('/agentes');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Agentes' })).toBeVisible();
    await a.tela('lista-de-agentes');
    await page.getByRole('button', { name: 'Escolher no catálogo' }).first().click();
    const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
    await expect(modal).toBeVisible();
    await a.tela('catalogo', modal);
    await a.tela('catalogo-com-a-pagina-por-tras');
    await a.fechar();
  });

  test('editor: cada etapa, janela de publicar e versões', async ({ page }, info) => {
    test.setTimeout(240_000);
    test.skip(!temAcesso, 'A Demo Alfa não tem o acesso liberado.');
    nomeDoAgente = `E2E axe ${sufixo()}`;
    agenteId = (await criarAgenteRascunho(api, nomeDoAgente)).id;
    const a = new Auditoria(page, info);

    await page.goto(`/agentes/${agenteId}`);
    await aguardarCasca(page);
    await expect(page.locator('#titulo-etapa')).toBeVisible();
    const total = await etapas(page).count();
    expect(total, 'o editor tem etapas').toBeGreaterThan(3);
    for (let i = 0; i < total; i++) {
      const botao = etapas(page).nth(i);
      const nome = ((await botao.locator('.u-editor__etapa-nome').textContent()) ?? `etapa ${i + 1}`).trim();
      await botao.click();
      await expect(page.locator('#titulo-etapa')).toBeVisible();
      await expect(botao).toHaveAttribute('aria-current', 'step');
      await a.tela(`editor-etapa-${i + 1}-${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
    }

    // O teste válido libera o botão Publicar (motor em demonstração: sem custo, nada sai da máquina).
    const teste = await api.post(`/agents/${agenteId}/test/messages`, { mensagem: 'Olá, qual é o horário de atendimento?' });
    expect(teste.status, JSON.stringify(teste.corpo)).toBe(200);
    await page.reload();
    await aguardarCasca(page);
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const janela = page.getByRole('dialog', { name: 'Publicar o agente' });
    await expect(janela).toBeVisible();
    await a.tela('janela-de-publicar', janela);
    await a.tela('janela-de-publicar-com-a-pagina-por-tras');
    await page.keyboard.press('Escape');
    await expect(janela).toBeHidden();

    // A tela de versões precisa de uma versão publicada: publica pela API (a janela já foi auditada acima).
    // `revisaoBase` é a revisão do rascunho AGORA (o editor pode ter salvo algo sozinho desde a criação).
    const atual = await api.get(`/agents/${agenteId}`);
    expect(atual.status, JSON.stringify(atual.corpo)).toBe(200);
    const pub = await api.post(`/agents/${agenteId}/publish`, { revisaoBase: atual.corpo.revisaoRascunho, nota: 'Versão publicada pelo teste de acessibilidade.' });
    expect(pub.status, JSON.stringify(pub.corpo)).toBe(200);
    await page.goto(`/agentes/${agenteId}/versoes`);
    await expect(page.getByRole('heading', { level: 1, name: 'Histórico de versões' })).toBeVisible();
    await expect(page.getByText('Versão publicada pelo teste de acessibilidade.')).toBeVisible();
    await a.tela('versoes');
    // Com rascunho não publicado e duas versões: o item do rascunho, a linha "Mudou:" e a comparação (E6.1).
    for (const [preset, publicar] of [['formal', true], ['proximo', false]] as const) {
      const g = await api.patch(`/agents/${agenteId}/draft`, { patch: { 'tom.preset': preset }, revisaoBase: (await api.get(`/agents/${agenteId}`)).corpo.revisaoRascunho });
      expect(g.status, JSON.stringify(g.corpo)).toBe(200);
      if (!publicar) continue;
      const p = await api.post(`/agents/${agenteId}/publish`, { revisaoBase: (await api.get(`/agents/${agenteId}`)).corpo.revisaoRascunho, nota: 'Segunda versão.' });
      expect(p.status, JSON.stringify(p.corpo)).toBe(200);
    }
    await page.reload();
    await expect(page.getByText('Mudou: Tom e identidade')).toHaveCount(2);
    await a.tela('versoes-com-rascunho');
    await page.getByRole('button', { name: 'Ver o que mudou na versão 2' }).click();
    const comparacao = page.getByRole('dialog', { name: 'Versão 1 comparada com a versão 2' });
    await expect(comparacao).toContainText('Formal e Objetivo');
    await a.tela('comparar-versoes', comparacao);
    await a.fechar();
  });

  test('editor: etapa do objetivo, antes e depois de escolher (só aparece em modelos com objetivos, como o SDR)', async ({ page }, info) => {
    test.skip(!temAcesso, 'A Demo Alfa não tem o acesso liberado.');
    const perfis = (await api.get('/profiles')).corpo.itens as Array<{ id: string; nome: string }>;
    const sdr = perfis.find((p) => p.nome === 'SDR');
    expect(sdr, 'o SDR está no catálogo da conta').toBeTruthy();
    const r = await api.post('/agents', { perfilId: sdr!.id, nome: `E2E axe objetivo ${sufixo()}` });
    expect(r.status, JSON.stringify(r.corpo)).toBe(201);
    try {
      const a = new Auditoria(page, info);
      await page.goto(`/agentes/${r.corpo.id}`);
      await aguardarCasca(page);
      await etapas(page).nth(1).click();
      const objetivos = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio');
      await expect(objetivos.first()).toBeAttached();
      await a.tela('editor-etapa-objetivo');
      await objetivos.first().check({ force: true });
      await expect(objetivos.first()).toBeChecked();
      await a.tela('editor-etapa-objetivo-escolhido');
      await a.fechar();
    } finally {
      await arquivarAgente(api, r.corpo.id);
    }
  });

  test('sobre a empresa, bases, guias, integração e habilidades', async ({ page }, info) => {
    const a = new Auditoria(page, info);
    const telas: Array<[rota: string, nome: string, titulo: RegExp]> = [
      ['/empresa', 'sobre-a-empresa', /^Sobre a empresa$/],
      ['/bases', 'bases', /^Bases de conhecimento$/],
      ['/guias', 'guias', /Guia/],
      ['/integracao', 'integracao', /^Integração$/],
      ['/habilidades', 'habilidades', /^Habilidades$/],
    ];
    for (const [rota, nome, titulo] of telas) {
      await page.goto(rota);
      await aguardarCasca(page);
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(titulo);
      await a.tela(nome);
      if (rota === '/empresa') {
        // As duas seções da página são irmãs, logo abaixo do título (h1): nenhum nível de título pulado (axe heading-order, que é "moderate").
        expect(a.outras.filter((x) => x.regra === 'heading-order'), 'níveis de título em sequência').toEqual([]);
        for (const secao of ['Canais de contato', 'Horário de funcionamento']) await expect(page.getByRole('heading', { level: 2, name: secao })).toBeVisible();
      }
    }
    // Uma base por dentro: criada aqui (a conta de demonstração pode não ter nenhuma) e arquivada no fim.
    const base = await api.post('/knowledge-bases', { nome: `E2E axe base ${sufixo()}`, descricao: 'Criada pelo teste de acessibilidade.', tipo: 'FAQ' });
    expect(base.status, JSON.stringify(base.corpo)).toBe(201);
    try {
      await page.goto(`/bases/${base.corpo.id}`);
      await aguardarCasca(page);
      await expect(page.getByRole('heading', { level: 1, name: /^E2E axe base/ })).toBeVisible();
      await a.tela('base-por-dentro');
    } finally {
      await api.post(`/knowledge-bases/${base.corpo.id}/archive`, {});
    }
    await a.fechar();
  });
});

// ---------- teclado ----------

/** Nome acessível aproximado do elemento em foco (rótulo ARIA, `<label>` ou texto), para saber ONDE o foco está sem usar o mouse. */
async function focoAtual(page: Page): Promise<{ papel: string; nome: string; dentroDeDialogo: boolean }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return { papel: '', nome: '', dentroDeDialogo: false };
    const rotulo = el.getAttribute('aria-label') ?? (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent : null) ?? el.closest('label')?.textContent ?? el.textContent ?? '';
    const papel = el.getAttribute('role') ?? (el.tagName === 'INPUT' ? ((el as HTMLInputElement).type === 'radio' ? 'radio' : 'textbox') : el.tagName === 'TEXTAREA' ? 'textbox' : el.tagName.toLowerCase());
    return { papel, nome: rotulo.replace(/\s+/g, ' ').trim(), dentroDeDialogo: el.closest('[role="dialog"]') !== null };
  });
}

/** Aperta Tab (só Tab) até o foco chegar no elemento pedido; falha com o caminho percorrido se não chegar em `limite` toques. */
async function tabAte(page: Page, alvo: { papel: string | RegExp; nome: RegExp }, limite = 80): Promise<void> {
  const visitados: string[] = [];
  for (let i = 0; i < limite; i++) {
    const f = await focoAtual(page);
    const papelOk = typeof alvo.papel === 'string' ? f.papel === alvo.papel : alvo.papel.test(f.papel);
    if (papelOk && alvo.nome.test(f.nome)) return;
    visitados.push(`${f.papel}:${f.nome.slice(0, 30)}`);
    await page.keyboard.press('Tab');
  }
  throw new Error(`O foco não chegou em ${String(alvo.papel)} "${alvo.nome}" em ${limite} toques de Tab. Passou por: ${visitados.slice(0, 40).join(' > ')}`);
}

/** O chat aceita enviar: antes de a tela terminar de carregar, o Enter não envia (o texto fica no campo). */
const prontoParaEnviar = (page: Page) => expect(page.getByRole('button', { name: 'Enviar mensagem' })).toBeEnabled();

test.describe('teclado: criar um agente e chegar à janela de publicar só com Tab, Enter e Espaço', () => {
  let api2: ClienteApi;
  let criado: string | undefined;
  test.beforeAll(async () => {
    api2 = await clienteApi('alfa');
    await limparSobrasE2E(api2);
    await garantirEmpresaPublicada(api2);
  });
  test.afterAll(async () => {
    await arquivarAgente(api2, criado);
    await limparSobrasE2E(api2);
  });

  test('do "Escolher no catálogo" até a janela "Publicar o agente", sem mouse', async ({ context, page }) => {
    test.setTimeout(180_000);
    test.skip(!(await acessoLiberado(api2)), 'A Demo Alfa não tem o acesso liberado.');
    await entrarComo(context, 'alfa');
    await page.setViewportSize({ width: 1440, height: 900 });
    const nome = `E2E teclado ${sufixo()}`;
    // Teclado de verdade: nenhum click(), nenhum focus() e nenhum check() no fluxo. Só Tab, Enter e Espaço; o texto dos campos é digitado.
    await page.goto('/agentes');
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Agentes' })).toBeVisible();

    await test.step('catálogo: abre com Enter e o foco vai para dentro da janela', async () => {
      await tabAte(page, { papel: 'button', nome: /Escolher no catálogo/ });
      await page.keyboard.press('Enter');
      const modal = page.getByRole('dialog', { name: 'Escolher no catálogo' });
      await expect(modal).toBeVisible();
      await expect.poll(async () => (await focoAtual(page)).dentroDeDialogo, { message: 'o foco entra na janela do catálogo' }).toBe(true);
    });

    await test.step('catálogo: escolhe o agente com Espaço, digita o nome e cria com Enter; o foco não escapa da janela', async () => {
      await tabAte(page, { papel: 'radio', nome: /Atendimento geral/ });
      await page.keyboard.press('Space');
      await expect(page.getByRole('dialog', { name: 'Escolher no catálogo' }).getByRole('radio', { name: /Atendimento geral/ })).toBeChecked();
      await tabAte(page, { papel: 'textbox', nome: /Nome do agente/ });
      await page.keyboard.type(nome);
      // Foco preso na janela (modal de verdade): vários Tab seguidos nunca saem dela.
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect((await focoAtual(page)).dentroDeDialogo, `Tab ${i + 1}: o foco continua dentro da janela`).toBe(true);
      }
      await tabAte(page, { papel: 'button', nome: /^Criar agente$/ });
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/agentes\/[0-9a-f-]{36}$/);
      criado = page.url().split('/').pop();
      await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
      // O horário da equipe (obrigatório para publicar) tem teste próprio em horario-equipe.spec.ts: aqui entra pela API.
      await definirHorarioEquipe(api2, criado!);
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: nome })).toBeVisible();
    });

    await test.step('editor: o chat de teste responde pelo teclado (Enter envia)', async () => {
      await aguardarCasca(page);
      const testar = page.getByRole('button', { name: 'Testar', exact: true });
      if (await testar.count()) {
        await tabAte(page, { papel: 'button', nome: /^Testar$/ });
        await page.keyboard.press('Enter');
      }
      const chat = page.getByRole('region', { name: 'Chat de teste' });
      await expect(chat).toBeVisible();
      await tabAte(page, { papel: 'textbox', nome: /Mensagem para o agente/ });
      await page.keyboard.type('Olá, qual é o horário de atendimento?');
      await prontoParaEnviar(page);
      await page.keyboard.press('Enter');
      // Resposta chegou de verdade (o selo muda), e não só o "digitando".
      await expect(page.getByText('Teste válido', { exact: true })).toBeVisible({ timeout: 30_000 });
    });

    await test.step('editor: chega ao botão Publicar e abre a janela com Enter; o foco vai para dentro dela', async () => {
      const publicar = page.getByRole('button', { name: 'Publicar', exact: true });
      await expect(publicar).toBeEnabled({ timeout: 15_000 });
      // Só Tab: depois do último controle da página o foco dá a volta e recomeça do topo, onde está o botão.
      await tabAte(page, { papel: 'button', nome: /^Publicar$/ }, 200);
      await page.keyboard.press('Enter');
      const janela = page.getByRole('dialog', { name: 'Publicar o agente' });
      await expect(janela).toBeVisible();
      await expect.poll(async () => (await focoAtual(page)).dentroDeDialogo, { message: 'o foco entra na janela de publicar' }).toBe(true);
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        expect((await focoAtual(page)).dentroDeDialogo, `Tab ${i + 1}: o foco continua dentro da janela de publicar`).toBe(true);
      }
    });
  });

  test('a resposta do chat não rouba o foco de quem já saiu do campo (janela de publicar aberta)', async ({ context, page }) => {
    test.skip(!(await acessoLiberado(api2)), 'A Demo Alfa não tem o acesso liberado.');
    const agente = await criarAgenteRascunho(api2, `E2E foco ${sufixo()}`);
    try {
      await entrarComo(context, 'alfa');
      await page.setViewportSize({ width: 1440, height: 900 });
      // Segura a resposta do chat até o teste soltar: a ordem dos fatos não depende da velocidade da máquina.
      let soltar = () => {};
      const presa = new Promise<void>((r) => (soltar = r));
      await page.route('**/test/messages', async (rota) => {
        await presa;
        await rota.continue();
      });
      await page.goto(`/agentes/${agente.id}`);
      await aguardarCasca(page);
      await tabAte(page, { papel: 'textbox', nome: /Mensagem para o agente/ }, 200);
      const pedido = page.waitForRequest((r) => r.url().includes('/test/messages'));
      await page.keyboard.type('Olá');
      await prontoParaEnviar(page);
      await page.keyboard.press('Enter');
      await pedido;
      await tabAte(page, { papel: 'button', nome: /^Publicar$/ }, 200);
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Publicar o agente' })).toBeVisible();
      await expect.poll(async () => (await focoAtual(page)).dentroDeDialogo).toBe(true);
      soltar();
      await expect(page.getByText('Teste válido', { exact: true })).toBeAttached({ timeout: 30_000 });
      await page.waitForTimeout(300); // o painel devolve o foco num setTimeout(0) depois da resposta
      expect((await focoAtual(page)).dentroDeDialogo, 'o foco continua na janela de publicar').toBe(true);
    } finally {
      await arquivarAgente(api2, agente.id);
    }
  });

  test('sem sair do campo, o foco volta para ele depois da resposta (para mandar a próxima mensagem)', async ({ context, page }) => {
    test.skip(!(await acessoLiberado(api2)), 'A Demo Alfa não tem o acesso liberado.');
    const agente = await criarAgenteRascunho(api2, `E2E foco ${sufixo()}`);
    try {
      await entrarComo(context, 'alfa');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/agentes/${agente.id}`);
      await aguardarCasca(page);
      const campo = page.getByRole('textbox', { name: 'Mensagem para o agente' });
      // Pelo teclado e também clicando em "Enviar mensagem" com o mouse.
      for (const enviar of [() => page.keyboard.press('Enter'), () => page.getByRole('button', { name: 'Enviar mensagem' }).click()]) {
        await campo.fill('Olá');
        await prontoParaEnviar(page);
        const resposta = page.waitForResponse((r) => r.url().includes('/test/messages') && r.ok());
        await enviar();
        await resposta;
        await expect(campo).toBeEnabled();
        await expect(campo).toBeFocused();
      }
    } finally {
      await arquivarAgente(api2, agente.id);
    }
  });
});
