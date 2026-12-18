// EMP-6 (DEV-364): aviso no topo do editor do agente quando os dados da empresa têm alterações não publicadas.
// O aviso fica junto dos avisos de ajustes não publicados do agente; quem edita a empresa vê o link para /empresa, o leitor não.
// A leitura é pela rota da empresa que já existe (GET /tenants/atual/empresa). Sem versão publicada não há "dados publicados
// antes" (o texto não vale): ali o aviso não aparece, e a pendência "Publique os dados da empresa antes..." já cobre o caso.
// Cada execução cria uma empresa nova pela Upp (o estado "nunca publicada" só existe antes da 1a publicação).
// Texto do rascunho (parte 1, seção 7), copiado ao pé da letra: se a tela trocar uma palavra, o teste acusa.
// Capturas em PASTA_EVIDENCIAS/emp6-aviso-editor (fora do repositório). Nada sai da máquina.
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { aguardarCasca, arquivarAgente, clienteApi, clienteApiDaEmpresa, criarAgenteRascunho, entrarComoEmpresa, PASTA_EVIDENCIAS, sufixo, vagasLivres, type AgenteCriado, type ClienteApi } from './ajudantes';

const PASTA = join(PASTA_EVIDENCIAS, 'emp6-aviso-editor');
let passo = 0;

const R1_7_TEXTO = 'Os dados da empresa têm alterações não publicadas. Os agentes ainda usam os dados publicados antes.';
const R1_7_LINK = 'Abrir os dados da empresa';

const avisos = (page: Page) => page.locator('.u-editor__avisos');
const aviso = (page: Page) => avisos(page).getByText(R1_7_TEXTO);
const linkEmpresa = (page: Page) => avisos(page).getByRole('link', { name: R1_7_LINK });

async function foto(page: Page, nome: string) {
  passo += 1;
  mkdirSync(PASTA, { recursive: true });
  await expect(page.getByText('Algo deu errado nesta tela')).toHaveCount(0);
  // A página rola por dentro da casca: o topo (título, selos e avisos) volta à vista antes da captura.
  await page.getByRole('heading', { level: 1 }).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: join(PASTA, `${String(passo).padStart(2, '0')}-${nome}.png`) });
}

test.describe.configure({ mode: 'serial' });

test.describe('EMP-6: aviso no editor do agente (empresa com alterações não publicadas)', () => {
  let upp: ClienteApi;
  let gestor: ClienteApi;
  let agente: AgenteCriado | undefined;
  const empresa = { id: randomUUID(), nome: `E2E Empresa aviso ${sufixo()}` };

  async function revisao(): Promise<number> {
    const r = await gestor.get('/tenants/atual/empresa');
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
    return r.corpo.rascunho.revisao as number;
  }
  async function alterarSetor(setor: string, extra: Record<string, string> = {}) {
    const r = await gestor.patch('/tenants/atual/empresa', { revisaoBase: await revisao(), setor, ...extra });
    expect(r.status, JSON.stringify(r.corpo)).toBe(200);
  }
  async function publicar(nota: string) {
    const r = await gestor.post('/tenants/atual/empresa/publish', { nota });
    expect([200, 201], JSON.stringify(r.corpo)).toContain(r.status);
  }
  async function abrirEditor(page: Page) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/agentes/${agente!.id}`);
    await aguardarCasca(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(agente!.nome);
    await expect(page.getByRole('navigation', { name: 'Etapas do agente' })).toBeVisible();
  }
  /** Espera a leitura da empresa terminar antes de conferir que o aviso NÃO está lá (senão a ausência passaria cedo demais). */
  async function abrirEditorEsperandoEmpresa(page: Page) {
    const leitura = page.waitForResponse((r) => /\/api\/tenants\/atual\/empresa$/.test(new URL(r.url()).pathname) && r.request().method() === 'GET');
    await abrirEditor(page);
    await leitura;
  }

  test.beforeAll(async () => {
    upp = await clienteApi('upp');
    const criada = await upp.post('/tenants', { company: empresa.id, nome: empresa.nome });
    expect([200, 201], JSON.stringify(criada.corpo)).toContain(criada.status);
    const liberada = await upp.patch(`/tenants/${empresa.id}/acesso`, { acessoHabilitado: true });
    expect(liberada.status, JSON.stringify(liberada.corpo)).toBe(200);
    gestor = await clienteApiDaEmpresa(empresa.id);
    if ((await vagasLivres(gestor)) < 1) {
      const limite = await upp.patch(`/tenants/${empresa.id}/limite`, { limiteAgentes: 1 });
      expect(limite.status, JSON.stringify(limite.corpo)).toBe(200);
    }
    agente = await criarAgenteRascunho(gestor, `E2E Aviso empresa ${sufixo()}`);
  });

  test.afterAll(async () => {
    await arquivarAgente(gestor, agente?.id);
  });

  test('empresa nunca publicada: sem o aviso, mesmo com rascunho preenchido', async ({ page, context }) => {
    // Publicar exige razão social, nome fantasia e CNPJ: o rascunho já nasce com eles (o 2º teste publica).
    await alterarSetor('Varejo', { razaoSocial: `Razão ${sufixo()}`, nomeFantasia: `Fantasia ${sufixo()}`, cnpj: '11222333000181' });
    await entrarComoEmpresa(context, empresa.id);
    await abrirEditorEsperandoEmpresa(page);
    await expect(aviso(page)).toHaveCount(0);
    await foto(page, 'nunca-publicada-sem-aviso');
  });

  test('empresa publicada e sem alterações: sem o aviso', async ({ page, context }) => {
    await publicar('Primeira versão');
    await entrarComoEmpresa(context, empresa.id);
    await abrirEditorEsperandoEmpresa(page);
    await expect(aviso(page)).toHaveCount(0);
    await foto(page, 'publicada-sem-aviso');
  });

  test('rascunho com alterações, quem edita a empresa: aviso com link para /empresa', async ({ page, context }) => {
    await alterarSetor('Atacado');
    await entrarComoEmpresa(context, empresa.id);
    await abrirEditor(page);
    await expect(aviso(page)).toBeVisible();
    await expect(linkEmpresa(page)).toHaveAttribute('href', '/empresa');
    // Fica no topo, junto dos selos do agente (onde aparece "Há alterações não publicadas"): é o primeiro dos avisos do editor.
    await expect(page.locator('.u-editor__sub')).toBeVisible();
    await expect(avisos(page).locator('> *').first()).toContainText(R1_7_TEXTO);
    await foto(page, 'rascunho-com-link');
    await linkEmpresa(page).click();
    await expect(page).toHaveURL(/\/empresa$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sobre a empresa');
    await foto(page, 'link-abre-sobre-a-empresa');
  });

  test('rascunho com alterações, leitor: aviso sem link', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    // O seed não cria leitor (toda entrada de cliente é gestora): a sessão vem da API e só o papel é trocado.
    await page.route(/\/api\/auth\/sessao$/, async (route) => {
      const resposta = await route.fetch();
      const corpo = await resposta.json();
      await route.fulfill({ response: resposta, json: { ...corpo, papel: 'CLIENTE_LEITOR' } });
    });
    await abrirEditor(page);
    await expect(aviso(page)).toBeVisible();
    await expect(linkEmpresa(page)).toHaveCount(0);
    await expect(avisos(page).getByRole('link')).toHaveCount(0);
    await foto(page, 'leitor-sem-link');
  });

  test('falha ao ler a empresa: editor abre normalmente, sem o aviso', async ({ page, context }) => {
    await entrarComoEmpresa(context, empresa.id);
    await page.route(/\/api\/tenants\/atual\/empresa$/, (route) => route.fulfill({ status: 500, json: { codigo: 'ERRO_INTERNO', mensagem: 'falha simulada' } }));
    await abrirEditorEsperandoEmpresa(page);
    await expect(aviso(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Algo deu errado nesta tela' })).toHaveCount(0);
    await foto(page, 'falha-na-leitura-sem-aviso');
  });

  test('depois de publicar a empresa, o aviso some', async ({ page, context }) => {
    await publicar('Setor atacado');
    await entrarComoEmpresa(context, empresa.id);
    await abrirEditorEsperandoEmpresa(page);
    await expect(aviso(page)).toHaveCount(0);
    await foto(page, 'publicada-de-novo-sem-aviso');
  });

  test('agente arquivado: sem o aviso, como os outros avisos de alterações', async ({ page, context }) => {
    await alterarSetor('Serviços');
    const r = await gestor.post(`/agents/${agente!.id}/archive`, {});
    expect([200, 201], JSON.stringify(r.corpo)).toContain(r.status);
    await entrarComoEmpresa(context, empresa.id);
    // Arquivado, o editor nem monta o aviso: a leitura da empresa não sai.
    const leituras: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET' && /\/api\/tenants\/atual\/empresa$/.test(new URL(req.url()).pathname)) leituras.push(req.url());
    });
    await abrirEditor(page);
    await expect(page.getByText('Este agente está arquivado')).toBeVisible();
    expect(leituras).toEqual([]);
    await expect(aviso(page)).toHaveCount(0);
    await foto(page, 'arquivado-sem-aviso');
  });
});
