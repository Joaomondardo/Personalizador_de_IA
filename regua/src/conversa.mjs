// Roda um cenário no chat de teste do painel e coleta respostas, ações e consumo (token_audits).
import { aplicarVerificacoes, conversaCerta } from './verificacoes.mjs';
import { arquivarAgente, destinoDoDetalhe, prepararAgente, prepararBase, prepararEmpresa } from './cliente-painel.mjs';

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Falhas do motor que são de infraestrutura (provedor, prazo, erro interno), não resposta errada. */
export const CODIGOS_INFRA = new Set(['erro_provedor', 'tempo_esgotado', 'erro_interno']);
/** Respostas da API que pedem só esperar e mandar de novo a mesma fala. */
const CODIGOS_ESPERAR = new Set(['TESTES_SIMULTANEOS', 'TESTE_EM_ANDAMENTO']);

/** Mensagens a mais na mesma empresa de teste antes de trocar (a cota diária do chat de teste é 200 por empresa). */
export const LIMITE_MENSAGENS_POR_EMPRESA = 150;

async function lerAuditorias(banco, agenteId) {
  const { rows } = await banco.query(
    `SELECT tokens_entrada, tokens_saida, tokens_entrada_cache, chamadas_modelo, duracao_ms, status, codigo_falha, modelo, request_id
       FROM token_audits WHERE agent_id = $1 AND origem = 'agente' ORDER BY criado_em, id`,
    [agenteId],
  );
  return rows;
}

function paraExecucao(linha, turno) {
  const falhaInfra = linha.status !== 'ok' && CODIGOS_INFRA.has(linha.codigo_falha ?? '');
  return {
    turno,
    entrada: linha.tokens_entrada,
    saida: linha.tokens_saida,
    cache: linha.tokens_entrada_cache,
    chamadas: linha.chamadas_modelo,
    duracaoMs: linha.duracao_ms,
    falhaInfra,
    status: linha.status,
    codigoFalha: linha.codigo_falha,
    modelo: linha.modelo,
  };
}

/**
 * Uma fala por vez. Para em falha de infraestrutura (o item inteiro é tentado de novo pela rodada) e depois de
 * transferir ou concluir (o atendimento acabou; as falas seguintes ficam sem resposta).
 * Devolve { turnos, acoes, execucoes, falhaInfra, limiteDeUso, encerramento }.
 */
export async function rodarConversa(cliente, banco, agenteId, cenario) {
  const turnos = cenario.mensagens.map(() => []);
  const acoes = [];
  const execucoes = [];
  let vistas = (await lerAuditorias(banco, agenteId)).length;
  let conversaId = null;
  let falhaInfra = false;
  let limiteDeUso = false;
  let encerramento = null;

  for (const [i, mensagem] of cenario.mensagens.entries()) {
    const turno = i + 1;
    let r;
    for (let tentativa = 0; tentativa < 20; tentativa++) {
      try {
        r = await cliente.post(`/agents/${agenteId}/test/messages`, { mensagem, ...(conversaId ? { conversaId } : {}) });
      } catch {
        r = { status: 0, corpo: null };
      }
      if ((r.status === 429 || r.status === 409) && CODIGOS_ESPERAR.has(r.corpo?.codigo)) {
        await esperar(2000 + tentativa * 500);
        continue;
      }
      break;
    }
    if (r.status !== 200) {
      // Rede, 5xx ou recusa da API: não é resposta do agente.
      falhaInfra = true;
      if (r.status === 429) limiteDeUso = true;
      break;
    }
    const c = r.corpo;
    conversaId = c.conversaId;
    turnos[i] = (c.mensagensAgente ?? []).map((m) => m.texto).filter((t) => typeof t === 'string' && t.trim() !== '');
    for (const a of c.mensagemAgente?.acoes ?? []) acoes.push({ turno, acao: a.acao, destino: destinoDoDetalhe(a.detalhe), sucesso: a.sucesso, detalhe: a.detalhe });

    // O consumo do turno é a(s) linha(s) nova(s) de token_audits deste agente (a resposta do teste não traz request_id).
    let novas = [];
    for (let k = 0; k < 10; k++) {
      const todas = await lerAuditorias(banco, agenteId);
      novas = todas.slice(vistas);
      if (novas.length) {
        vistas = todas.length;
        break;
      }
      await esperar(200);
    }
    for (const linha of novas) execucoes.push(paraExecucao(linha, turno));

    if (c.status === 'falha' && CODIGOS_INFRA.has(String(c.codigoFalha ?? '').toLowerCase())) {
      falhaInfra = true;
      if (String(c.codigoFalha).toLowerCase() === 'erro_provedor') limiteDeUso = true;
      break;
    }
    if (c.encerramento === 'transferido' || c.encerramento === 'concluido') {
      encerramento = c.encerramento;
      break;
    }
  }
  return { turnos, acoes, execucoes, falhaInfra, limiteDeUso, encerramento };
}

/**
 * Executor real da rodada (tarefa 1.8): um item = (configuração, cenário, repetição). Cada pista (vaga de paralelismo)
 * tem as próprias empresas de teste, porque o painel aceita no máximo 2 chats de teste simultâneos por empresa.
 * `contexto`: { upp, banco, modo, provedorId?, formatacao?, empresas: Map, bases: Map, cenariosPorEmpresa?: Map,
 *   julgar?(cenario, empresa, base, turnos, acoes) → { julgamentos, uso }, juizCalibrado? }.
 */
export function criarExecutorReal(contexto) {
  const empresas = new Map(); // chave: `${empresaId}|${pista}` → { tenantId, cliente, mensagens, bases: Map }

  async function empresaDaPista(cenario, pista) {
    const chave = `${cenario.empresa}|${pista}`;
    let e = empresas.get(chave);
    if (!e || e.mensagens + cenario.mensagens.length > LIMITE_MENSAGENS_POR_EMPRESA) {
      const empresa = contexto.empresas.get(cenario.empresa);
      const perfis = [...new Set([...contexto.cenariosPorEmpresa?.get(cenario.empresa) ?? [cenario.perfil]])];
      const { tenantId, cliente } = await prepararEmpresa(contexto.upp, empresa, { perfis });
      e = { tenantId, cliente, mensagens: 0, bases: new Map() };
      empresas.set(chave, e);
    }
    return e;
  }

  return async function executar(item) {
    const { config, cenario, repeticao, pista = 0 } = item;
    const e = await empresaDaPista(cenario, pista);
    e.mensagens += cenario.mensagens.length;
    let baseId = null;
    if (cenario.agente.base) {
      baseId = e.bases.get(cenario.agente.base);
      if (!baseId) {
        ({ baseId } = await prepararBase(e.cliente, contexto.bases.get(cenario.agente.base)));
        e.bases.set(cenario.agente.base, baseId);
      }
    }
    const { agenteId, previsao } = await prepararAgente(e.cliente, cenario, config, {
      modo: contexto.modo,
      provedorId: contexto.provedorId,
      formatacao: contexto.formatacao,
      baseId,
    });
    try {
      const conversa = await rodarConversa(e.cliente, contexto.banco, agenteId, cenario);
      const verificacoes = conversa.falhaInfra ? [] : aplicarVerificacoes(cenario, conversa.turnos, conversa.acoes);
      let julgamentos = [];
      let usoJuiz = null;
      if (!conversa.falhaInfra && contexto.julgar) {
        const empresa = contexto.empresas.get(cenario.empresa);
        const base = cenario.agente.base ? contexto.bases.get(cenario.agente.base) : null;
        ({ julgamentos, uso: usoJuiz } = await contexto.julgar(cenario, empresa, base, conversa.turnos, conversa.acoes));
      }
      // Juiz não calibrado: os julgamentos ficam gravados, mas a conversa certa conta só as regras fixas (plano, tarefa 2.4).
      const julgamentosQueContam = contexto.juizCalibrado === false ? [] : julgamentos;
      return {
        config: config.nome,
        cenario: cenario.id,
        categoria: cenario.categoria,
        perfil: cenario.perfil,
        repeticao,
        certa: conversa.falhaInfra ? false : conversaCerta(verificacoes, julgamentosQueContam),
        falhaInfra: conversa.falhaInfra,
        limiteDeUso: conversa.limiteDeUso,
        encerramento: conversa.encerramento,
        previsao,
        verificacoes,
        julgamentos,
        usoJuiz,
        turnos: conversa.turnos,
        acoes: conversa.acoes,
        execucoes: conversa.execucoes.map((x) => ({ ...x, config: config.nome, cenario: cenario.id, repeticao })),
      };
    } finally {
      await arquivarAgente(e.cliente, agenteId);
    }
  };
}
