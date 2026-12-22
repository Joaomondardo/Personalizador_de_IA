// Ajudantes dos testes E2E. Entram nas contas de demonstracao pelo mesmo caminho do Uppchannel (POST /auth/entrar com link
// assinado) e entregam o cookie de sessao ao navegador. O segredo vem do .env da raiz e nunca e impresso nem registrado.
// Nao abrem banco: tudo o que e preparado ou limpo passa pela API, com a sessao da propria conta.
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import type { GuiaUpp } from '../src/app/_api/guia-upp';

const RAIZ = join(__dirname, '..', '..', '..');

function lerEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  const arquivo = join(RAIZ, '.env');
  if (existsSync(arquivo)) {
    for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
      const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
  }
  return { ...env, ...(process.env as Record<string, string>) };
}
const ENV = lerEnv();

export const URL_API = process.env.E2E_API_URL ?? `http://127.0.0.1:${ENV.API_PORTA ?? '3101'}`;
export const URL_WEB = process.env.E2E_WEB_URL ?? 'http://localhost:3100';
export const ORIGEM = new URL(ENV.WEB_URL ?? URL_WEB).origin;

/** Ids das contas de demonstracao: a Upp e lida do banco por e2e/preparar.ts (id gerado na criacao); as demais vem de idFixo('tenant:<chave>'). */
export const COMPANY = {
  upp: process.env.E2E_COMPANY_UPP ?? '',
  alfa: idFixo('tenant:alfa'),
  beta: idFixo('tenant:beta'),
} as const;
export type Conta = keyof typeof COMPANY;

function idFixo(nome: string): string {
  const { createHash } = require('node:crypto') as typeof import('node:crypto');
  const h = createHash('sha256').update(`personalizador-seed:${nome}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

interface Extras {
  pessoaId?: string;
  pessoaNome?: string;
}

/** Parametros assinados do link de entrada (formato v1: HMAC-SHA256 de "v1|company|exp|nonce|pessoaId|pessoaNome"). */
export function parametrosDeEntrada(company: string, { pessoaId = '', pessoaNome = '' }: Extras = {}): URLSearchParams {
  // P9 (SEC-4): a conta Upp só aceita o segredo de ADMINISTRADOR (interno); as contas cliente, o do Uppchannel.
  const nomeDoSegredo = company.toLowerCase() === COMPANY.upp ? 'SEGREDO_ENTRADA_ADMIN' : 'UPPCHANNEL_SEGREDO_ENTRADA';
  const segredo = ENV[nomeDoSegredo];
  if (!segredo) throw new Error(`${nomeDoSegredo} ausente no .env.`);
  const exp = Math.floor(Date.now() / 1000) + 120;
  const nonce = randomBytes(16).toString('base64url');
  const sig = createHmac('sha256', segredo).update(['v1', company.toLowerCase(), exp, nonce, pessoaId, pessoaNome].join('|')).digest('hex');
  const q = new URLSearchParams({ company, exp: String(exp), nonce, sig });
  if (pessoaId) q.set('pessoaId', pessoaId);
  if (pessoaNome) q.set('pessoaNome', pessoaNome);
  return q;
}

/** Caminho (relativo ao painel) do link de entrada assinado: abrir no navegador faz a entrada de verdade pela tela /entrar. */
export function linkDeEntrada(conta: Conta, extras: Extras = {}): string {
  return `/entrar?${parametrosDeEntrada(COMPANY[conta], extras).toString()}`;
}

/**
 * Abre o link na tela e devolve a situacao do POST /auth/entrar. A API aceita 10 entradas por minuto por IP, e na suite completa os testes
 * anteriores (mesmo IP) podem ter gastado o limite: so nesse caso (429) espera a janela e abre de novo. Quem usa da ao teste mais tempo.
 */
export async function abrirLinkDeEntrada(page: Page, link: () => string): Promise<number> {
  for (let tentativa = 1; ; tentativa++) {
    const resposta = page.waitForResponse((r) => r.url().endsWith('/auth/entrar') && r.request().method() === 'POST');
    await page.goto(link());
    const status = (await resposta).status();
    if (status !== 429 || tentativa === 8) return status;
    console.log(`limite de entradas: 429 na tentativa ${tentativa}, aguardando a janela`);
    await page.waitForTimeout(10_000);
  }
}

/** A conta Upp so entra por link COM pessoa (SEC-006); `e2e-upp` e MASTER ficticio concedido pelo seed (P9). */
const PESSOA_UPP: Extras = { pessoaId: 'e2e-upp', pessoaNome: 'Teste E2E Upp' };

/**
 * A API de desenvolvimento reinicia sozinha (nest --watch) quando alguem edita o codigo: espera ate 90 s ela voltar
 * em vez de falhar o teste por causa de ECONNREFUSED.
 */
export async function aguardarApi(limiteMs = 90_000): Promise<void> {
  const fim = Date.now() + limiteMs;
  let ultimo = 'sem resposta';
  while (Date.now() < fim) {
    try {
      const r = await fetch(`${URL_API}/saude`);
      if (r.ok) return;
      ultimo = `status ${r.status}`;
    } catch (e) {
      ultimo = (e as Error).message;
    }
    await new Promise((res) => setTimeout(res, 1500));
  }
  throw new Error(`API fora do ar em ${URL_API} (${ultimo}). Suba o banco e a API (npm run banco:subir, npm run banco:preparar, npm run api).`);
}

/** Repete a chamada se a conexao cair (API reiniciando): ECONNRESET/ECONNREFUSED nao sao falha do produto testado. */
async function comRepeticao<T>(fn: () => Promise<T>, tentativas = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= tentativas) throw e;
      await aguardarApi();
    }
  }
}

/** POST /auth/entrar direto na API. Cada chamada sai de um IP de documentacao proprio (o limite das rotas publicas e por IP). */
export async function entrarNaApi(conta: Conta): Promise<{ cookie: { name: string; value: string }; status: number }> {
  return entrarNaApiDaEmpresa(COMPANY[conta], conta === 'upp' ? PESSOA_UPP : {}, conta);
}

/** Como `entrarNaApi`, para qualquer conta cliente pelo `company` (ex.: empresa criada pelo proprio teste). */
export async function entrarNaApiDaEmpresa(company: string, extras: Extras = {}, rotulo = company): Promise<{ cookie: { name: string; value: string }; status: number }> {
  await aguardarApi();
  const q = parametrosDeEntrada(company, extras);
  const corpo: Record<string, unknown> = { company, exp: Number(q.get('exp')), nonce: q.get('nonce'), sig: q.get('sig') };
  if (extras.pessoaId) corpo.pessoaId = extras.pessoaId;
  if (extras.pessoaNome) corpo.pessoaNome = extras.pessoaNome;
  const ip = `203.0.113.${1 + (randomBytes(1)[0] % 254)}`;
  const r = await comRepeticao(() =>
    fetch(`${URL_API}/auth/entrar`, {
      method: 'POST',
      headers: { Origin: ORIGEM, 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify(corpo),
    }),
  );
  const par = r.headers.getSetCookie().map((c) => c.split(';')[0]).find((c) => c.startsWith('upp_sessao='));
  if (r.status !== 200 || !par) throw new Error(`Entrada na conta "${rotulo}" falhou (${r.status}). A API esta de pe, em demonstracao, com o seed aplicado?`);
  const i = par.indexOf('=');
  return { cookie: { name: par.slice(0, i), value: par.slice(i + 1) }, status: r.status };
}

/** Entra na conta e coloca o cookie de sessao no contexto do navegador (sem passar pela tela /entrar). */
export async function entrarComo(context: BrowserContext, conta: Conta): Promise<void> {
  const { cookie } = await entrarNaApi(conta);
  await context.addCookies([{ ...cookie, url: URL_WEB, httpOnly: true, sameSite: 'Lax' }]);
}

/** Pessoa ficticia da EQUIPE da Upp (papel UPP). O seed nao a cria: `entrarComoEquipe` da o acesso na primeira vez em cada banco local. */
const PESSOA_EQUIPE = { pessoaId: 'e2e-equipe', pessoaNome: 'Pessoa da Equipe E2E' };

/** Entra na conta Upp com o papel UPP de verdade. O livro e imutavel: o acesso e dado uma vez e fica (409 `EQUIPE_JA_CONCEDIDA` depois). */
export async function entrarComoEquipe(context: BrowserContext): Promise<void> {
  const { pessoaId, pessoaNome } = PESSOA_EQUIPE;
  const r = await (await clienteApi('upp')).post('/upp-admins/team', { pessoaId, pessoaRotulo: pessoaNome, motivo: 'pessoa ficticia dos testes ponta a ponta' });
  if (r.status !== 201 && r.corpo?.codigo !== 'EQUIPE_JA_CONCEDIDA') throw new Error(`Acesso de equipe nao concedido (${r.status}): ${JSON.stringify(r.corpo)}`);
  await entrarComoEmpresa(context, COMPANY.upp, PESSOA_EQUIPE);
}

/** Como `entrarComo`, para qualquer conta cliente pelo `company`. `pessoaId` distingue duas pessoas na mesma empresa. */
export async function entrarComoEmpresa(context: BrowserContext, company: string, extras: Extras = {}): Promise<void> {
  const { cookie } = await entrarNaApiDaEmpresa(company, extras);
  await context.addCookies([{ ...cookie, url: URL_WEB, httpOnly: true, sameSite: 'Lax' }]);
}

export interface RespostaApi<T = any> {
  status: number;
  corpo: T;
}

/** Cliente da API com a sessao da conta, para preparar e limpar dados. Nunca apaga: so cria e arquiva. */
export async function clienteApi(conta: Conta) {
  return clienteApiComSessao(await entrarNaApi(conta));
}

/** Como `clienteApi`, para qualquer conta cliente pelo `company`. */
export async function clienteApiDaEmpresa(company: string) {
  return clienteApiComSessao(await entrarNaApiDaEmpresa(company));
}

async function clienteApiComSessao({ cookie }: { cookie: { name: string; value: string } }) {
  const ip = `203.0.113.${1 + (randomBytes(1)[0] % 254)}`;
  async function chamar<T = any>(metodo: string, caminho: string, corpo?: unknown): Promise<RespostaApi<T>> {
    const headers: Record<string, string> = { Origin: ORIGEM, Cookie: `${cookie.name}=${cookie.value}`, 'X-Forwarded-For': ip };
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const r = await comRepeticao(() => fetch(`${URL_API}${caminho}`, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) }));
    const texto = await r.text();
    let json: any = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      json = texto;
    }
    return { status: r.status, corpo: json };
  }
  return {
    get: <T = any>(c: string) => chamar<T>('GET', c),
    post: <T = any>(c: string, corpo: unknown = {}) => chamar<T>('POST', c, corpo),
    patch: <T = any>(c: string, corpo: unknown) => chamar<T>('PATCH', c, corpo),
    put: <T = any>(c: string, corpo: unknown) => chamar<T>('PUT', c, corpo),
  };
}
export type ClienteApi = Awaited<ReturnType<typeof clienteApi>>;

/**
 * Guia da equipe Upp, como a API o entrega a uma conta da Upp. O texto nao esta no codigo do painel (guia-separado.spec.ts): os testes que
 * comparam a tela com o guia o leem daqui.
 */
export async function guiaDaUpp(): Promise<GuiaUpp> {
  const r = await (await clienteApi('upp')).get<GuiaUpp>('/upp-guide');
  expect(r.status, 'GET /upp-guide com a conta da Upp').toBe(200);
  return r.corpo;
}

/** Sufixo unico por execucao: os dados criados pelos testes nunca colidem com os do seed nem entre execucoes. */
export const sufixo = () => `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;

/** Aguarda o painel terminar de montar a casca (barra lateral presente). */
export async function aguardarCasca(page: Page): Promise<void> {
  await page.locator('aside.u-sidebar').waitFor({ state: 'attached' });
}

/**
 * Esteira de criação (DEV-361): num agente que nunca foi publicado as etapas abrem em ordem. Avança com o "Próxima etapa" até o título da
 * etapa pedida, usando o "Estou ciente" quando o aviso de campo recomendado vazio aparece. Na etapa do objetivo (passo 2, G4), escolhe o
 * primeiro objetivo se o agente não tiver um (é o que trava o avanço quando o modelo exige o objetivo) e responde as perguntas
 * obrigatórias, que travam essa etapa. O nome vazio não trava o avanço.
 */
export async function irParaEtapa(page: Page, titulo: string): Promise<void> {
  const alvo = page.getByRole('heading', { level: 2, name: titulo });
  const atual = page.locator('#titulo-etapa');
  const ciente = page.getByRole('button', { name: 'Estou ciente' });
  const objetivos = page.getByRole('group', { name: /Escolha o que este agente/ }).getByRole('radio');
  await expect(atual).toBeVisible();
  // Esteira por agente (21/12): pergunta obrigatória sem resposta trava a etapa do objetivo; responde com a primeira opção (ou um texto).
  const trava = page.getByRole('alert').filter({ hasText: 'Para continuar' });
  for (let i = 0; i < 12 && !(await alvo.isVisible()); i++) {
    const antes = await atual.textContent();
    // Etapa do objetivo sem nada escolhido: escolhe o primeiro. Tenta de novo se a tela se mexer no meio do clique (a lista desce quando
    // chegam as pendências da etapa, e o clique forçado cairia fora do cartão).
    if ((await objetivos.count()) > 0 && (await objetivos.evaluateAll((r) => r.every((x) => !(x as HTMLInputElement).checked)))) {
      await expect(async () => objetivos.first().check({ force: true, timeout: 2_000 })).toPass({ timeout: 15_000 });
    }
    await page.getByRole('button', { name: 'Próxima etapa' }).click();
    await expect.poll(async () => (await ciente.isVisible()) || (await trava.isVisible()) || (await atual.textContent()) !== antes, { timeout: 15_000 }).toBe(true);
    if ((await atual.textContent()) === antes && (await trava.isVisible()) && (await responderObrigatorias(page)) > 0) continue;
    if (await ciente.isVisible()) {
      await ciente.click();
      await page.getByRole('button', { name: 'Próxima etapa' }).click();
      await expect.poll(async () => (await atual.textContent()) !== antes, { timeout: 15_000 }).toBe(true);
    }
  }
  await expect(alvo).toBeVisible();
}

/** Pasta das evidencias (screenshots), fora do repositorio: Downloads/etapa4-capturas. Sobrescreva com E2E_EVIDENCIAS. */
export const PASTA_EVIDENCIAS = process.env.E2E_EVIDENCIAS ?? join(homedir(), 'Downloads', 'etapa4-capturas');

export interface AgenteCriado {
  id: string;
  nome: string;
  revisaoRascunho: number;
}

/** Acesso da conta liberado pela Upp. Sem limite de agentes desde 18/12: sem acesso, o teste que cria agente e pulado com o motivo. */
export async function acessoLiberado(api: ClienteApi): Promise<boolean> {
  const r = await api.get('/agents/acesso');
  return r.status === 200 && r.corpo.acessoHabilitado === true;
}

/** Responde as perguntas obrigatórias marcadas na etapa do objetivo: primeira opção, primeira caixa ou um texto curto. Devolve quantas respondeu. */
async function responderObrigatorias(page: Page): Promise<number> {
  const faltando = page.locator('.u-agente-pergunta, .u-field').filter({ has: page.getByText('Responda esta pergunta. Ela é obrigatória para este agente.') });
  const total = await faltando.count();
  for (let i = 0; i < total; i++) {
    const p = faltando.first();
    const salvou = page.waitForResponse((r) => r.url().includes('/draft') && r.request().method() === 'PATCH', { timeout: 15_000 }).catch(() => undefined);
    // Clica no próprio elemento, não na coordenada: a lista desce quando os avisos aparecem, e o clique forçado caía na pergunta de baixo.
    if ((await p.getByRole('radio').count()) > 0) await p.getByRole('radio').first().dispatchEvent('click');
    else if ((await p.getByRole('checkbox').count()) > 0) await p.getByRole('checkbox').first().dispatchEvent('click');
    else await p.getByRole('textbox').first().fill('Resposta do teste e2e');
    await salvou;
    await expect(faltando).toHaveCount(total - i - 1);
  }
  return total;
}

/** Cria um agente rascunho (agente "Atendimento geral" do catalogo do seed) com nome unico. Quem chama e responsavel por arquivar. */
/** Horário da equipe dos agentes de teste (publicar exige o horário, PASSO 2 de 21/12): segunda a sexta, 08:00 às 18:00. */
export const HORARIO_EQUIPE_E2E = [1, 2, 3, 4, 5].map((dia) => ({ dia, inicio: '08:00', fim: '18:00' }));

/** `semHorario`: o agente fica como nasce, sem o horário da equipe (a publicação fica bloqueada). */
export async function criarAgenteRascunho(api: ClienteApi, nome: string, opcoes: { semHorario?: boolean } = {}): Promise<AgenteCriado> {
  const perfis = await api.get('/profiles');
  const perfil = perfis.corpo?.itens?.find((p: { nome: string }) => p.nome === 'Atendimento geral');
  if (!perfil) throw new Error('Agente "Atendimento geral" do seed nao esta publicado no catalogo da conta.');
  const r = await api.post('/agents', { perfilId: perfil.id, nome });
  if (r.status !== 201) throw new Error(`Nao foi possivel criar o agente de teste (${r.status}): ${JSON.stringify(r.corpo)}`);
  // Passo 1 da esteira (G4, 21/12): o nome dado na criação já é o nome do agente (`identidade.nome`) e o nome da lista.
  if (opcoes.semHorario) return { id: r.corpo.id as string, nome, revisaoRascunho: r.corpo.revisaoRascunho };
  return { id: r.corpo.id as string, nome, revisaoRascunho: await definirHorarioEquipe(api, r.corpo.id) };
}

/** Grava o horário da equipe (publicar exige) no agente que já existe, como o criado pela tela. Devolve a revisão nova do rascunho. */
export async function definirHorarioEquipe(api: ClienteApi, id: string): Promise<number> {
  const revisaoBase = (await api.get(`/agents/${id}`)).corpo?.revisaoRascunho;
  const h = await api.patch(`/agents/${id}/draft`, { patch: { 'horarios.faixas': HORARIO_EQUIPE_E2E }, revisaoBase });
  if (h.status !== 200) throw new Error(`Nao foi possivel gravar o horario da equipe do agente de teste (${h.status}): ${JSON.stringify(h.corpo)}`);
  return h.corpo.revisao;
}

/**
 * EMP-5: empresa nunca publicada bloqueia a publicação dos agentes. Os testes que precisam de "Publicar" liberado publicam os dados da empresa
 * antes (dados fictícios; nada sai da máquina). Não faz nada se a empresa já tem versão publicada.
 */
export async function garantirEmpresaPublicada(api: ClienteApi): Promise<void> {
  const atual = await api.get('/tenants/atual/empresa');
  if (atual.corpo?.publicada) return;
  // O nome fantasia é o nome que a conta já tem: a lista de empresas da Upp e a sessão continuam mostrando o mesmo nome.
  const nome = (await api.get('/auth/sessao')).corpo?.conta?.nome as string | undefined;
  if (!nome) throw new Error('Nao foi possivel ler o nome da conta para preparar a empresa de teste.');
  const gravou = await api.patch('/tenants/atual/empresa', { revisaoBase: atual.corpo.rascunho.revisao, setor: 'Varejo', razaoSocial: `${nome} Ltda`, nomeFantasia: nome, cnpj: '11222333000181' });
  if (gravou.status !== 200) throw new Error(`Nao foi possivel preparar a empresa de teste (${gravou.status}): ${JSON.stringify(gravou.corpo)}`);
  const pub = await api.post('/tenants/atual/empresa/publish', { nota: 'Preparo dos testes' });
  if (![200, 201].includes(pub.status)) throw new Error(`Nao foi possivel publicar a empresa de teste (${pub.status}): ${JSON.stringify(pub.corpo)}`);
}

/** Limpeza: arquiva (nunca apaga) o agente, devolvendo a vaga da empresa. Ignora falha para nao mascarar o resultado do teste. */
export async function arquivarAgente(api: ClienteApi, id: string | undefined): Promise<void> {
  if (!id) return;
  try {
    await api.post(`/agents/${id}/archive`, {});
  } catch {
    // a vaga volta na proxima limpeza; o teste ja tem o seu resultado
  }
}

/** Arquiva sobras de execucoes anteriores abortadas: so agentes com o prefixo "E2E " desta suite, nunca dados do seed. */
export async function limparSobrasE2E(api: ClienteApi): Promise<void> {
  const r = await api.get('/agents?estado=TODOS&porPagina=100');
  for (const a of r.corpo?.itens ?? []) {
    if (typeof a.nome === 'string' && a.nome.startsWith('E2E ') && a.estado !== 'ARQUIVADO') await arquivarAgente(api, a.id);
  }
}

/** Registra os hosts de todas as requisicoes da pagina: prova que o fluxo nao falou com nada fora do painel local. */
export function observarHosts(page: Page): Set<string> {
  const hosts = new Set<string>();
  page.on('request', (req) => {
    try {
      const u = new URL(req.url());
      if (u.protocol === 'http:' || u.protocol === 'https:') hosts.add(u.host);
    } catch {
      // data:, blob: e afins nao saem da maquina
    }
  });
  return hosts;
}
