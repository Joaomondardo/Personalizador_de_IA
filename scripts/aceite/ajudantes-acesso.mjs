// Ajudantes dos aceites de empresas e acesso. Não alteram os dados do seed: criam empresas com
// identificadores únicos (não há DELETE para o painel_app) e fecham o acesso no fim.
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPANY, consultarAuditoria, corpoDeEntrada, criarCliente, URL_API } from './ajudantes.mjs';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Cada cliente sai de um IP de documentação (TEST-NET-3) próprio: o limite das rotas públicas é por IP. */
export function novoCliente() {
  const ip = `203.0.113.${1 + (randomBytes(1)[0] % 254)}`;
  const base = criarCliente(URL_API);
  const xff = { 'X-Forwarded-For': ip };
  return {
    ...base,
    get: (c, h) => base.get(c, { ...xff, ...h }),
    post: (c, corpo, h) => base.post(c, corpo, { ...xff, ...h }),
    put: (c, corpo, h) => base.put(c, corpo, { ...xff, ...h }),
    patch: (c, corpo, h) => base.patch(c, corpo, { ...xff, ...h }),
    /** Entrada por link assinado (cada chamada leva um nonce novo). */
    entrar: (company, extras = {}) => base.post('/auth/entrar', corpoDeEntrada(company, extras), xff),
    /** Entrada com corpo livre (casos de recusa: assinatura errada, sem assinatura, etc.). */
    entrarComCorpo: (corpo) => base.post('/auth/entrar', corpo, xff),
  };
}

/** Abre uma sessão na conta (uuid). `extras` aceita pessoaId e pessoaNome. */
export async function entrarComo(company, extras = {}) {
  const c = novoCliente();
  const r = await c.entrar(company, extras);
  if (r.status !== 200) throw new Error(`Entrada na conta ${company} falhou (${r.status}).`);
  return c;
}

/** Atalhos das contas do seed. */
// A conta Upp só entra por link assinado COM pessoa (SEC-006): o aceite usa uma pessoa fixa.
export const entrarUpp = (extras = {}) => entrarComo(COMPANY.upp, { pessoaId: 'aceite-upp', pessoaNome: 'Aceite Upp', ...extras });
export const entrarAlfa = (extras) => entrarComo(COMPANY.alfa, extras);
export const entrarBeta = (extras) => entrarComo(COMPANY.beta, extras);

export const sufixoUnico = () => randomBytes(4).toString('hex');

/** Master cria uma empresa de teste (nasce desabilitada e com limite 0). */
export async function criarEmpresaDeTeste(master, prefixo = 'aceite') {
  const sufixo = sufixoUnico();
  // `company` é o uuid da conta (no produto vem do Uppchannel) e vira o id da empresa; o slug interno é gerado pelo servidor.
  const r = await master.post('/tenants', { company: randomUUID(), nome: `Empresa ${prefixo} ${sufixo}`, setor: 'Teste' });
  if (r.status !== 201 && r.status !== 200) throw new Error(`Não criou a empresa de teste: ${r.status} ${JSON.stringify(r.corpo)}`);
  return { id: r.corpo.id, company: r.corpo.id, slug: r.corpo.slug, nome: r.corpo.nome, sufixo };
}

/**
 * Espera a auditoria (gravada fora da requisição em alguns eventos) trazer o evento que satisfaz `serve`.
 * Lê no banco (`consultarAuditoria`): a rota /audit-logs saiu com a tela de Auditoria. O primeiro parâmetro ficou
 * para não mexer em cada chamada; não é usado.
 */
export async function esperarAuditoria(_upp, consulta, serve, tentativas = 20) {
  for (let i = 0; i < tentativas; i++) {
    const itens = await consultarAuditoria(consulta);
    const achado = itens.find(serve);
    if (achado) return achado;
    await new Promise((ok) => setTimeout(ok, 250));
  }
  return null;
}

/** Limpeza: fecha o acesso e o limite das empresas criadas pelo teste (não há DELETE para o painel). */
export async function limpar(upp, { empresas = [] }) {
  for (const e of empresas) {
    await upp.patch(`/tenants/${e.id}/acesso`, { acessoHabilitado: false });
    await upp.patch(`/tenants/${e.id}/limite`, { limiteAgentes: 0 });
  }
}

/**
 * O modelo de formatação é obrigatório para testar e publicar (etapa "Formatação da mensagem"). Os aceites escolhem o próprio
 * modelo do agente, que existe no mesmo provedor. Devolve a resposta do PATCH.
 */
export async function escolherModeloDeFormatacao(cliente, agenteId) {
  const a = await cliente.get(`/agents/${agenteId}`);
  const r = await cliente.patch(`/agents/${agenteId}/draft`, { patch: { 'formatacao.modelo': a.corpo.config.ia.modelo }, revisaoBase: a.corpo.revisaoRascunho });
  if (r.status !== 200) throw new Error(`Não foi possível escolher o modelo de formatação: ${JSON.stringify(r.corpo)}`);
  return r;
}
