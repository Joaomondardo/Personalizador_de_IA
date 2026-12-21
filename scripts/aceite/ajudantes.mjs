// Ajudantes dos testes de aceite (node --test). Falam HTTP com a API já em execução
// (npm run api) em modo demonstração, com o seed aplicado (npm run banco:preparar).
import { createHmac, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { idDaContaUpp, idDoTenant } from '../../painel/api/scripts/lib/seed-dados.mjs';
import { exigirBancoDeTesteLocal } from './trava-banco.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** .env da raiz (sem dependências): o que já estiver no ambiente do processo tem prioridade. */
export function lerEnv() {
  const env = {};
  const arquivo = join(raiz, '.env');
  if (existsSync(arquivo)) {
    for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
      const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
  }
  const completo = { ...env, ...process.env };
  exigirBancoDeTesteLocal(completo); // SEC-5: aceite com banco direto só no banco local de desenvolvimento
  return completo;
}

const env = lerEnv();

export const URL_API = process.env.ACEITE_API_URL ?? `http://127.0.0.1:${env.API_PORTA ?? '3101'}`;
export const ORIGEM = new URL(env.WEB_URL ?? 'http://localhost:3100').origin;

/** Id da conta Upp: gerado pelo banco na criação (não há id fixo), lido como dono do esquema (DATABASE_URL_DONO). */
async function lerIdDaContaUpp() {
  if (!env.DATABASE_URL_DONO) throw new Error('DATABASE_URL_DONO ausente no .env: os aceites precisam dele para achar a conta Upp.');
  const pg = createRequire(join(raiz, 'painel', 'api', 'package.json'))('pg');
  const cliente = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
  await cliente.connect();
  try {
    const id = await idDaContaUpp(cliente);
    if (!id) throw new Error('A conta Upp ainda não existe neste banco (rode npm run banco:preparar).');
    return id;
  } finally {
    await cliente.end();
  }
}

/**
 * Auditoria lida direto no banco, como dono do esquema: a rota de leitura (/audit-logs) saiu da v2 com a tela de
 * Auditoria (docs/fundacao.md, seção 4.1), mas a gravação ficou e é ela que os aceites conferem.
 * `tipo` filtra pelo começo (como a rota fazia); devolve as linhas mais recentes primeiro, com os nomes de campo da API.
 */
export async function consultarAuditoria({ tipo, tenantId, limite = 200 } = {}) {
  const pg = createRequire(join(raiz, 'painel', 'api', 'package.json'))('pg');
  const cliente = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
  await cliente.connect();
  try {
    const { rows } = await cliente.query(
      `SELECT id, tenant_id AS "tenantId", autor_id AS "autorId", autor_nome AS "autorNome", papel, tipo, entidade,
              entidade_id AS "entidadeId", resumo, mudancas, criado_em AS "criadoEm"
         FROM audit_logs
        WHERE ($1::text IS NULL OR tipo LIKE $1 || '%') AND ($2::uuid IS NULL OR tenant_id = $2::uuid)
        ORDER BY criado_em DESC, id DESC
        LIMIT $3`,
      [tipo ?? null, tenantId ?? null, limite],
    );
    return rows;
  } finally {
    await cliente.end();
  }
}

/**
 * `company` do link = id (uuid) da conta. A conta Upp tem o id gerado pelo banco (lido acima); as demais, ids do seed
 * (`idFixo`). O slug antigo (`demo-alfa`) é só rótulo interno e a API o recusa como `company`.
 */
export const COMPANY = {
  upp: await lerIdDaContaUpp(),
  alfa: idDoTenant('alfa'),
  beta: idDoTenant('beta'),
};
export const SLUG_ANTIGO = { upp: 'upp', alfa: 'demo-alfa', beta: 'demo-beta' };

/** Corpo assinado de `POST /auth/entrar` (faz o papel do Uppchannel). O segredo vem do .env e nunca é impresso. */
export function corpoDeEntrada(company, { pessoaId, pessoaNome, exp, nonce, segredo } = {}) {
  // P9 (SEC-4): a conta Upp só aceita o segredo de ADMINISTRADOR (interno); as contas cliente, o do Uppchannel.
  const nomeDoSegredo = company.toLowerCase() === COMPANY.upp ? 'SEGREDO_ENTRADA_ADMIN' : 'UPPCHANNEL_SEGREDO_ENTRADA';
  segredo ??= env[nomeDoSegredo];
  if (!segredo) throw new Error(`${nomeDoSegredo} ausente no .env.`);
  const expiracao = exp ?? Math.floor(Date.now() / 1000) + 120;
  const nonceUsado = nonce ?? randomBytes(16).toString('base64url');
  const sig = createHmac('sha256', segredo)
    .update(['v1', company.toLowerCase(), expiracao, nonceUsado, pessoaId ?? '', pessoaNome ?? ''].join('|'))
    .digest('hex');
  return { company, exp: expiracao, nonce: nonceUsado, sig, ...(pessoaId ? { pessoaId } : {}), ...(pessoaNome ? { pessoaNome } : {}) };
}

/** Falha com mensagem clara se a API não está de pé, em vez de um erro de rede obscuro. */
export async function exigirApi() {
  try {
    const r = await fetch(`${URL_API}/saude`);
    if (r.ok) return;
  } catch {
    // cai na mensagem abaixo
  }
  throw new Error(`API fora do ar em ${URL_API}. Suba o banco e a API (npm run banco:subir, npm run banco:preparar, npm run api) antes dos testes de aceite.`);
}

/** Cliente HTTP com jar de cookies; envia Origin em toda mutação (a API recusa sem ele). */
export function criarCliente(baseUrl = URL_API) {
  const cookies = new Map();

  async function chamar(metodo, caminho, corpo, cabecalhos = {}) {
    const headers = { Origin: ORIGEM, ...cabecalhos };
    if (cookies.size) headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(`${baseUrl}${caminho}`, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo), redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) {
      const [par] = c.split(';');
      const i = par.indexOf('=');
      const nome = par.slice(0, i);
      const valor = par.slice(i + 1);
      if (valor) cookies.set(nome, valor);
      else cookies.delete(nome);
    }
    const texto = await r.text();
    let json = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      // resposta não JSON (CSV, SSE): fica em `texto`
    }
    return { status: r.status, corpo: json, texto, headers: r.headers };
  }

  return {
    get: (c, h) => chamar('GET', c, undefined, h),
    post: (c, corpo, h) => chamar('POST', c, corpo, h),
    put: (c, corpo, h) => chamar('PUT', c, corpo, h),
    patch: (c, corpo, h) => chamar('PATCH', c, corpo, h),
    delete: (c, h) => chamar('DELETE', c, undefined, h),
    temSessao: () => cookies.has('upp_sessao'),
    /** POST /auth/entrar com link assinado. Devolve a resposta; a sessão fica no cookie upp_sessao. */
    async entrar(company, extras = {}, cabecalhos = {}) {
      return chamar('POST', '/auth/entrar', corpoDeEntrada(company, extras), cabecalhos);
    },
  };
}

/** Revisão atual do rascunho do agente: vai em `revisaoBase` ao publicar e ao restaurar uma versão (a API recusa sem ela). */
export async function revisaoDoRascunho(cliente, agenteId) {
  const r = await cliente.get(`/agents/${agenteId}`);
  if (r.status !== 200) throw new Error(`Não foi possível ler a revisão do rascunho (${r.status}): ${JSON.stringify(r.corpo)}`);
  return r.corpo.revisaoRascunho;
}

/**
 * Cadastra o horário da equipe (segunda a sexta, 08:00 às 18:00) no rascunho do agente. Publicar exige o horário (PASSO 2 de 21/12):
 * os fluxos que publicam chamam isto ANTES de testar, porque o horário entra no hash do teste.
 */
export async function definirHorarioEquipe(cliente, agenteId) {
  const detalhe = (await cliente.get(`/agents/${agenteId}`)).corpo;
  const faixas = [1, 2, 3, 4, 5].map((dia) => ({ dia, inicio: '08:00', fim: '18:00' }));
  const r = await cliente.patch(`/agents/${agenteId}/draft`, { patch: { 'horarios.faixas': faixas }, revisaoBase: detalhe.revisaoRascunho });
  if (r.status !== 200) throw new Error(`não gravou o horário da equipe: ${r.status} ${JSON.stringify(r.corpo)}`);
}

/** Publicar um agente exige os dados da empresa publicados ao menos uma vez (EMP-5). Dados fictícios; não faz nada se já houver versão. */
export async function garantirEmpresaPublicada(cliente) {
  const empresa = (await cliente.get('/tenants/atual/empresa')).corpo;
  if (empresa.publicada) return;
  const nome = (await cliente.get('/auth/sessao')).corpo.conta.nome;
  const g = await cliente.patch('/tenants/atual/empresa', { revisaoBase: empresa.rascunho.revisao, setor: 'Varejo', razaoSocial: `${nome} Ltda`, nomeFantasia: nome, cnpj: '11222333000181' });
  if (g.status !== 200) throw new Error(`não gravou os dados da empresa: ${g.status} ${JSON.stringify(g.corpo)}`);
  const p = await cliente.post('/tenants/atual/empresa/publish', { nota: 'Preparo do aceite' });
  if (![200, 201].includes(p.status)) throw new Error(`não publicou a empresa: ${p.status} ${JSON.stringify(p.corpo)}`);
}
