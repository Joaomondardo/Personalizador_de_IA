// Aceite do Gestor de Atendimento do começo ao fim (PR D4), contra a API em execução em modo demonstração: cria, configura, a coleta roda no canal
// simulado, publica, e o gateway só entrega os números ao telefone de "Quem pode conversar com o Gestor?". Nada chega ao Uppchannel.
// O atendimento em curso (de onde o gateway tira o telefone) é um job posto e apagado por este teste. O agente e a base são ARQUIVADOS no fim.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';
import { COMPANY, definirHorarioEquipe, exigirApi, garantirEmpresaPublicada, lerEnv, revisaoDoRascunho, URL_API } from './ajudantes.mjs';
import { entrarAlfa, RAIZ, sufixoUnico } from './ajudantes-acesso.mjs';

const NUMEROS = 'ler_numeros_atendimento';
const DO_GESTOR = '+5548999990021';

describe('Gestor de Atendimento: do modelo aos números', () => {
  const sufixo = sufixoUnico();
  const env = lerEnv();
  const jobs = [];
  let gestor;
  let banco;
  let agenteId;
  let baseId;
  let versaoId;
  const rascunho = async () => (await gestor.get(`/agents/${agenteId}`)).corpo;

  /** Põe uma conversa em atendimento com este telefone. */
  const atender = async (telefone) => {
    const [id, conversaId] = [randomUUID(), `aceite-gestor-${jobs.length}-${sufixo}`];
    await banco.query(
      `INSERT INTO jobs (id, tenant_id, tipo, payload, status, agente_id, bloqueado_ate, atualizado_em)
       VALUES ($1, $2, 'atendimento.processar_mensagem', $3, 'EXECUTANDO', $4, now() + interval '10 minutes', now())`,
      [id, COMPANY.alfa, JSON.stringify({ conversaId, contato: { id: 'ct-1', nome: 'Aceite', telefone } }), agenteId],
    );
    jobs.push(id);
    return conversaId;
  };
  const ler = async (conversaId, parametros = {}) => {
    const r = await fetch(`${URL_API}/internal/acoes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GATEWAY_TOKEN_SERVICO}`, 'X-Request-Id': randomUUID() },
      body: JSON.stringify({ tenant_id: COMPANY.alfa, agente_id: agenteId, snapshot_id: versaoId, modo: 'producao', conversa_id: conversaId, acao: NUMEROS, parametros }),
    });
    assert.equal(r.status, 200);
    return r.json();
  };

  before(async () => {
    await exigirApi();
    gestor = await entrarAlfa();
    await garantirEmpresaPublicada(gestor);
    banco = new (createRequire(join(RAIZ, 'painel', 'api', 'package.json'))('pg').Client)({ connectionString: env.DATABASE_URL_DONO });
    await banco.connect();
  });
  after(async () => {
    if (jobs.length) await banco.query('DELETE FROM jobs WHERE id = ANY($1::uuid[])', [jobs]);
    await banco?.end();
    if (agenteId) await gestor.post(`/agents/${agenteId}/archive`, {});
    if (baseId) await gestor.post(`/knowledge-bases/${baseId}/archive`, {});
  });

  it('nasce do modelo com a leitura travada e ligada; configura, testa e publica', async () => {
    const perfil = (await gestor.get('/profiles')).corpo.itens.find((p) => p.nome === 'Gestor de Atendimento');
    assert.ok(perfil, 'Gestor de Atendimento fora do catálogo');
    const a = await gestor.post('/agents', { perfilId: perfil.id, nome: `Aceite gestor ${sufixo}` });
    assert.equal(a.status, 201, JSON.stringify(a.corpo));
    agenteId = a.corpo.id;
    assert.deepEqual((await rascunho()).config.habilidades.ativas, ['consultar_base', NUMEROS]);

    const respostas = { 'quem-pode': 'Dona: (48) 99999-0021', 'equipes-acompanhadas': 'Comercial, Suporte', 'por-atendente': false };
    const o = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'objetivo.id': 'resumir', 'objetivo.respostas': respostas }, revisaoBase: (await rascunho()).revisaoRascunho });
    assert.equal(o.status, 200, JSON.stringify(o.corpo));

    const b = await gestor.post('/knowledge-bases', { nome: `Base aceite gestor ${sufixo}`, tipo: 'FAQ', descricao: '' });
    assert.ok([200, 201].includes(b.status), JSON.stringify(b.corpo));
    baseId = b.corpo.id ?? b.corpo.base?.id;
    // O card "Equipes e o que cada uma atende" é obrigatório para publicar.
    const f = await gestor.post(`/knowledge-bases/${baseId}/items/faq`, { pergunta: 'O que a equipe Comercial atende?', resposta: 'Pedidos de orçamento.', cardId: 'equipes-responsaveis' });
    assert.ok([200, 201, 202].includes(f.status), JSON.stringify(f.corpo));
    for (let i = 0; i < 100 && (await gestor.get(`/knowledge-bases/${baseId}`)).corpo.itens?.[0]?.status !== 'PRONTO'; i++) await esperar(300);
    await definirHorarioEquipe(gestor, agenteId);
    const v = await gestor.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId }], revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.equal(v.status, 200, JSON.stringify(v.corpo));

    const t = await gestor.post(`/agents/${agenteId}/test/messages`, { mensagem: 'O que a equipe Comercial atende?' });
    assert.equal(t.status, 200, JSON.stringify(t.corpo));
    assert.equal(t.corpo.status, 'ok', JSON.stringify(t.corpo));
    const p = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Aceite do gestor', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.ok([200, 201].includes(p.status), JSON.stringify(p.corpo));
    const versoes = (await gestor.get(`/agents/${agenteId}/versions`)).corpo;
    versaoId = (versoes.itens ?? versoes).find((x) => x.vigente).id;
  });

  it('a coleta roda sozinha e o telefone autorizado recebe os números, só das equipes escolhidas e sem atendentes', async () => {
    const conversa = await atender(DO_GESTOR);
    let r = await ler(conversa);
    // A varredura é de minuto em minuto.
    for (let i = 0; i < 30 && r.dados?.situacao === 'sem_coleta'; i++) {
      assert.match(r.dados.avisos[0], /^Ainda não tenho os números do atendimento\./);
      await esperar(3000);
      r = await ler(conversa);
    }
    assert.equal(r.sucesso, true, JSON.stringify(r));
    const d = r.dados;
    assert.equal(d.situacao, 'ok', JSON.stringify(d));
    assert.equal(d.demonstracao, true);
    assert.ok(d.agora.total.abertos > 0, JSON.stringify(d.agora));
    assert.equal(d.periodo.nome, 'hoje');
    assert.deepEqual([...new Set([...d.agora.por_equipe, ...d.periodo.por_equipe].map((e) => e.nome))].filter((n) => !['Comercial', 'Suporte'].includes(n)), []);
    assert.doesNotMatch(JSON.stringify(d), /por_atendente|demo-|99999/);

    const semana = await ler(conversa, { periodo: 'ultimos_7_dias', comparar: 'sim' });
    assert.ok(semana.dados.periodo.total.recebidos > 0, JSON.stringify(semana.dados.periodo));
    assert.ok(semana.dados.periodo.total.medidos_primeira_resposta >= 0);
    assert.equal(semana.dados.periodo_anterior.nome, 'ultimos_7_dias');
  });

  it('telefone fora da lista: só a recusa, sem nenhum número', async () => {
    const r = await ler(await atender('+5548911112222'));
    assert.equal(r.dados.situacao, 'sem_acesso');
    assert.deepEqual(Object.keys(r.dados).sort(), ['resposta', 'situacao']);
  });
});
