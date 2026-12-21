// Monta empresa, base e agente pela API da régua, com as rotas que o painel já usa.
// Nada aqui lê a chave do modelo: o provedor real é cadastrado em chave.mjs (nível 2).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { RAIZ } from './ambiente.mjs';

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Catálogo fictício do canal simulado (painel/api/src/modulos/canais/infrastructure/adapters/simulado/canal-simulado.ts). */
export const CATALOGO_SIMULADO = Object.freeze({
  equipes: [
    { id: 'demo-equipe-comercial', nome: 'Comercial', chave: 'comercial' },
    { id: 'demo-equipe-suporte', nome: 'Suporte', chave: 'suporte' },
    { id: 'demo-equipe-financeiro', nome: 'Financeiro', chave: 'financeiro' },
  ],
  atendentes: [
    { id: 'demo-atendente-ana', nome: 'Ana Souza', chave: 'ana_souza' },
    { id: 'demo-atendente-bruno', nome: 'Bruno Lima', chave: 'bruno_lima' },
  ],
});

/** Habilidades que a régua liga e desliga por cenário; as demais ficam como o perfil deixou. */
const HABILIDADES_DA_REGUA = new Set([
  'transferir_para_equipe',
  'transferir_para_atendente',
  'concluir_atendimento',
  'atualizar_contato',
  'criar_card_crm',
  'alterar_card_crm',
  'anotar_card',
  'marcar_resultado_card',
]);

/**
 * Nome do destino a partir do `detalhe` da ação de teste. Com a lista de destinos configurada, o painel escreve
 * `para o destino "<chave>"`; a chave leva ao id do catálogo simulado e o id ao nome.
 */
export function destinoDoDetalhe(detalhe) {
  const m = /para o destino "([^"]+)"/.exec(detalhe ?? '');
  if (!m) return null;
  const item = [...CATALOGO_SIMULADO.equipes, ...CATALOGO_SIMULADO.atendentes].find((x) => x.chave === m[1]);
  return item ? item.nome : null;
}

function exigir(r, oQue, aceitos = [200, 201]) {
  if (!aceitos.includes(r.status)) {
    const codigo = r.corpo?.codigo ? ` ${r.corpo.codigo}` : '';
    const msg = r.corpo?.mensagem ? `: ${String(r.corpo.mensagem).slice(0, 200)}` : '';
    const erro = new Error(`${oQue} falhou (${r.status}${codigo})${msg}`);
    // Recusa da API (4xx que não é limite nem conflito momentâneo) é erro de montagem: tentar de novo não adianta.
    erro.fatal = r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 409;
    throw erro;
  }
  return r.corpo;
}

/** Cliente pg (dono do esquema, como os aceites) para ler token_audits. */
export async function abrirBanco(env) {
  const pg = createRequire(join(RAIZ, 'painel', 'api', 'package.json'))('pg');
  const banco = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
  await banco.connect();
  return banco;
}

/** Ajudantes de acesso dos aceites (import tardio: o módulo lê o .env e o banco ao carregar). */
export async function ajudantesDeAcesso() {
  return import('../../scripts/aceite/ajudantes-acesso.mjs');
}

/**
 * Cria a empresa de teste, abre o acesso, grava o rascunho dos dados da empresa e os produtos e confere que os
 * perfis usados aparecem para ela. Devolve o id e um cliente com sessão na empresa.
 */
export async function prepararEmpresa(upp, empresa, { perfis = [] } = {}) {
  const { criarEmpresaDeTeste, entrarComo } = await ajudantesDeAcesso();
  const e = await criarEmpresaDeTeste(upp, `regua ${empresa.id}`.slice(0, 40));
  exigir(await upp.patch(`/tenants/${e.id}/acesso`, { acessoHabilitado: true }), 'abrir o acesso da empresa');

  const atual = exigir(await upp.get(`/tenants/${e.id}/empresa`), 'ler os dados da empresa');
  const campos = Object.fromEntries(Object.entries(empresa.dados ?? {}).filter(([, v]) => typeof v === 'string'));
  // Só o rascunho: o chat de teste usa o rascunho dos dados da empresa, e publicar exigiria um CNPJ (a régua não inventa um).
  exigir(await upp.patch(`/tenants/${e.id}/empresa`, { revisaoBase: atual.rascunho.revisao, ...campos }), 'gravar os dados da empresa');
  if (empresa.produtos) exigir(await upp.patch(`/tenants/${e.id}/dados`, { produtos: empresa.produtos }), 'gravar os produtos');

  const cliente = await entrarComo(e.company);
  if (perfis.length) {
    const visiveis = exigir(await cliente.get('/profiles'), 'listar os perfis').itens.map((p) => p.nome);
    for (const nome of perfis) {
      if (!visiveis.includes(nome)) await liberarPerfil(upp, nome, e.id);
    }
  }
  return { tenantId: e.id, cliente };
}

/** Acrescenta a empresa à liberação do perfil, sem tirar as que já tinham. */
async function liberarPerfil(upp, nome, tenantId) {
  const perfil = exigir(await upp.get('/profiles'), 'listar os perfis (Upp)').itens.find((p) => p.nome === nome);
  if (!perfil) throw new Error(`O perfil "${nome}" não existe no banco da régua.`);
  const detalhe = exigir(await upp.get(`/profiles/${perfil.id}`), 'ler o perfil');
  if (detalhe.todasEmpresas) return;
  const tenantIds = [...new Set([...(detalhe.tenantIds ?? []), tenantId])];
  exigir(await upp.put(`/profiles/${perfil.id}/tenants`, { todasEmpresas: false, tenantIds }), 'liberar o perfil');
}

/** Cria a base de perguntas e respostas e espera todos os itens ficarem prontos. */
export async function prepararBase(cliente, base, { prazoMs = 120_000 } = {}) {
  const b = exigir(await cliente.post('/knowledge-bases', { nome: base.nome, tipo: 'FAQ', descricao: '' }), 'criar a base');
  const baseId = b.id ?? b.base?.id;
  for (const item of base.itens) {
    exigir(await cliente.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: item.pergunta, resposta: item.resposta }), 'gravar item da base', [200, 201, 202]);
  }
  const limite = Date.now() + prazoMs;
  while (Date.now() < limite) {
    const itens = (await cliente.get(`/knowledge-bases/${baseId}`)).corpo?.itens ?? [];
    if (itens.length === base.itens.length && itens.every((x) => x.status === 'PRONTO')) return { baseId };
    if (itens.some((x) => x.status === 'FALHA' || x.status === 'ERRO')) throw new Error(`A base ${base.id} tem item com falha no processamento.`);
    await esperar(400);
  }
  throw new Error(`A base ${base.id} não ficou pronta em ${prazoMs / 1000} s.`);
}

const cachePerfis = new WeakMap();
async function idDoPerfil(cliente, nome) {
  if (!cachePerfis.has(cliente)) cachePerfis.set(cliente, exigir(await cliente.get('/profiles'), 'listar os perfis').itens);
  const p = cachePerfis.get(cliente).find((x) => x.nome === nome);
  if (!p) throw new Error(`O perfil "${nome}" não está liberado para a empresa de teste.`);
  return p.id;
}

/**
 * Campos do Modelo de IA no rascunho. O modelo de formatação não vai: desde 19/12 a conta cliente não o vê nem o altera, e o painel usa
 * o modelo que o provedor marca com `formatacao` (chave.mjs marca o da grade). Demonstração: o modelo da grade é ignorado, nada muda.
 */
export const patchDoModelo = (modo, config, provedorId) =>
  modo === 'real' ? { 'ia.provedorId': provedorId, 'ia.modelo': config.modelo, 'ia.esforco': config.esforco ?? null } : {};

/**
 * Cria o agente a partir do perfil e aplica o rascunho do cenário e da configuração.
 * `ids`: { modo: 'demonstracao' | 'real', provedorId?, baseId? }.
 * Devolve o id do agente e a previsão da tela (token-estimate), quando houver.
 */
export async function prepararAgente(cliente, cenario, config, ids) {
  const perfilId = await idDoPerfil(cliente, cenario.perfil);
  const criado = exigir(await cliente.post('/agents', { perfilId, nome: `Régua ${cenario.id}`.slice(0, 60) }), 'criar o agente');
  const agenteId = criado.id;
  try {
    const atual = exigir(await cliente.get(`/agents/${agenteId}`), 'ler o agente');
    const cfg = atual.config;
    const a = cenario.agente;
    const patch = patchDoModelo(ids.modo, config, ids.provedorId);
    if (a.tom) patch['tom.preset'] = a.tom;
    if (a.regrasCliente) patch['regras.cliente'] = a.regrasCliente.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const doPerfil = (cfg.habilidades?.ativas ?? []).filter((h) => !HABILIDADES_DA_REGUA.has(h));
    patch['habilidades.ativas'] = [...new Set([...doPerfil, ...a.habilidades])];
    const acoes = { ...(cfg.habilidades?.acoes ?? {}) };
    // Com a lista de destinos (o catálogo inteiro), o detalhe da ação diz para onde foi. Ver "Decisões minhas" no STATUS.
    if (a.habilidades.includes('transferir_para_equipe')) acoes.transferir_para_equipe = { destinos: CATALOGO_SIMULADO.equipes.map(({ chave, id, nome }) => ({ chave, id, nome })) };
    if (a.habilidades.includes('transferir_para_atendente')) acoes.transferir_para_atendente = { destinos: CATALOGO_SIMULADO.atendentes.map(({ chave, id, nome }) => ({ chave, id, nome })) };
    if (Object.keys(acoes).length) patch['habilidades.acoes'] = acoes;

    const salvo = exigir(await cliente.patch(`/agents/${agenteId}/draft`, { patch, revisaoBase: atual.revisaoRascunho }), 'gravar o rascunho');
    let revisao = salvo.revisao;

    if (a.base) {
      if (!ids.baseId) throw new Error(`O cenário ${cenario.id} usa a base ${a.base}, que não foi preparada.`);
      const v = exigir(await cliente.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId: ids.baseId }], revisaoBase: revisao }), 'vincular a base');
      revisao = v?.revisao ?? revisao;
    }

    let previsao = null;
    const est = await cliente.post(`/agents/${agenteId}/token-estimate`, {});
    if (est.status === 200) {
      const e = est.corpo?.estimativa ?? est.corpo;
      previsao = { simples: e?.simples?.estimativa ?? null, comAcoes: e?.comAcoes?.estimativa ?? null };
    }
    return { agenteId, previsao };
  } catch (erro) {
    await arquivarAgente(cliente, agenteId);
    throw erro;
  }
}

export async function arquivarAgente(cliente, agenteId) {
  try {
    await cliente.post(`/agents/${agenteId}/archive`, {});
  } catch {
    // arquivar é limpeza: a falha não muda o resultado da conversa
  }
}

export async function arquivarBase(cliente, baseId) {
  try {
    await cliente.post(`/knowledge-bases/${baseId}/archive`, {});
  } catch {
    // idem
  }
}
