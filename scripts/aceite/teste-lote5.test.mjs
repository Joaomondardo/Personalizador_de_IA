// Aceite do Lote 5 contra a API em execução (login real, motor em demonstração, banco do seed). Usa demo-alfa.
// Cobre: horário simulado no chat de teste (critério 17), contato de teste editável, cota diária (429), campo oculto
// indistinguível de campo desconhecido, a gravação do consumo (a leitura /token-usage saiu com a tela de consumo) e a recusa à conta Upp.
// A cota é uma linha global de `settings`: o teste a ajusta por SEGUNDOS no banco e a restaura no fim (precisa de
// DATABASE_URL_DONO no .env). Tudo que cria é ARQUIVADO no fim.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { COMPANY, exigirApi, lerEnv } from './ajudantes.mjs';
import { entrarAlfa, entrarBeta, entrarUpp, RAIZ, sufixoUnico } from './ajudantes-acesso.mjs';

const CHAVE_COTA = 'teste.cota_diaria_mensagens';

describe('Lote 5: chat de teste (horário simulado, contato, cota) e consumo', () => {
  let gestor;
  let upp;
  let beta;
  let agenteId;
  let banco;
  let cotaOriginal;
  const sufixo = sufixoUnico();
  const enviar = (corpo) => gestor.post(`/agents/${agenteId}/test/messages`, corpo);

  before(async () => {
    await exigirApi();
    gestor = await entrarAlfa();
    upp = await entrarUpp();
    beta = await entrarBeta();
    const perfis = await gestor.get('/profiles');
    const perfil = perfis.corpo.itens.find((p) => p.nome === 'Atendimento geral');
    assert.ok(perfil, 'perfil do seed ausente');
    const a = await gestor.post('/agents', { perfilId: perfil.id, nome: `Aceite lote5 ${sufixo}` });
    assert.equal(a.status, 201, JSON.stringify(a.corpo));
    agenteId = a.corpo.id;

    const env = lerEnv();
    if (env.DATABASE_URL_DONO) {
      const pg = createRequire(join(RAIZ, 'painel', 'api', 'package.json'))('pg');
      banco = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
      await banco.connect();
      cotaOriginal = (await banco.query('SELECT valor FROM settings WHERE chave = $1', [CHAVE_COTA])).rows[0]?.valor ?? null;
    }
  });

  after(async () => {
    if (banco) {
      if (cotaOriginal === null) await banco.query('DELETE FROM settings WHERE chave = $1', [CHAVE_COTA]);
      else await banco.query('UPDATE settings SET valor = $2::jsonb WHERE chave = $1', [CHAVE_COTA, JSON.stringify(cotaOriginal)]);
      await banco.end();
    }
    if (agenteId) await gestor.post(`/agents/${agenteId}/archive`, {});
  });

  it('horário simulado em qualquer dia e hora (domingo 03:00 incluso): o agente atende 24 h, o motor responde e valida o teste', async () => {
    for (const quando of ['2026-12-13T03:00:00-03:00', '2026-12-14T10:00:00-03:00']) {
      const r = await enviar({ mensagem: 'Qual o prazo de entrega?', agoraSimulado: quando });
      assert.equal(r.status, 200, JSON.stringify(r.corpo));
      assert.equal(r.corpo.foraDoHorario, undefined, 'não existe mais resposta de fora do horário');
      assert.equal(r.corpo.status, 'ok', JSON.stringify(r.corpo));
      assert.equal(r.corpo.testeValido, true);
      assert.ok(r.corpo.consumo.chamadasModelo >= 1);
      assert.equal(r.corpo.consumo.modelo, undefined, 'o cliente não recebe o modelo');
    }
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.ok(e.corpo.agoraSimulado, 'o horário simulado fica na sessão');
  });

  it('entradas inválidas de horário e contato são 400', async () => {
    assert.equal((await enviar({ mensagem: 'oi', agoraSimulado: 'amanhã cedo' })).status, 400);
    assert.equal((await enviar({ mensagem: 'oi', agoraSimulado: '2026-12-14T10:00:00' })).status, 400, 'sem fuso');
    assert.equal((await enviar({ mensagem: 'oi', contatoTeste: { nome: '', telefone: '+55 11 90000-0000' } })).status, 400);
    assert.equal((await enviar({ mensagem: 'oi', contatoTeste: { nome: 'Ana', telefone: 'abc' } })).status, 400);
  });

  it('contato de teste editável: fica na sessão; sem ele vale o fictício padrão', async () => {
    const contato = { nome: 'Maria de Teste', telefone: '+55 11 98888-7777' };
    const r = await enviar({ mensagem: 'Quem sou eu?', contatoTeste: contato });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    const e = await gestor.get(`/agents/${agenteId}/test`);
    assert.deepEqual(e.corpo.contatoTeste, contato);
    await gestor.post(`/agents/${agenteId}/test/restart`, {});
    assert.deepEqual((await gestor.get(`/agents/${agenteId}/test`)).corpo.contatoTeste, { nome: 'Contato de teste', telefone: '+55 11 90000-0000' });
  });

  it('cota diária: ao acabar, 429 COTA_TESTE_ATINGIDA e a mensagem não é gravada; depois de restaurar a cota, volta a funcionar', async (t) => {
    if (!banco) return t.skip('DATABASE_URL_DONO ausente: sem como ajustar a cota por segundos.');
    const usadas = (await banco.query(
      // As conversas da Upp têm cota própria (DEV-361, entrega 6): não entram na da empresa.
      `SELECT count(*)::int AS n FROM test_messages m JOIN tenants t ON t.id = m.tenant_id JOIN test_sessions s ON s.id = m.sessao_id
       WHERE t.id = '${COMPANY.alfa}' AND m.papel = 'usuario' AND NOT s.da_upp
         AND m.criado_em >= (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')`,
    )).rows[0].n;
    await banco.query(`INSERT INTO settings (chave, valor, atualizado_em) VALUES ($1, $2::jsonb, now()) ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`, [CHAVE_COTA, JSON.stringify(usadas + 1)]);
    try {
      const ok = await enviar({ mensagem: 'última da cota' });
      assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
      const negada = await enviar({ mensagem: 'passou da cota' });
      assert.equal(negada.status, 429, JSON.stringify(negada.corpo));
      assert.equal(negada.corpo.codigo, 'COTA_TESTE_ATINGIDA');
      const e = await gestor.get(`/agents/${agenteId}/test`);
      assert.ok(!e.corpo.mensagens.some((m) => m.texto === 'passou da cota'), 'a mensagem recusada não é gravada');
    } finally {
      if (cotaOriginal === null) await banco.query('DELETE FROM settings WHERE chave = $1', [CHAVE_COTA]);
      else await banco.query('UPDATE settings SET valor = $2::jsonb WHERE chave = $1', [CHAVE_COTA, JSON.stringify(cotaOriginal)]);
    }
    assert.equal((await enviar({ mensagem: 'cota restaurada' })).status, 200);
  });

  it('SEC-08: campo oculto e campo desconhecido têm a MESMA resposta para o cliente', async () => {
    const oculto = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'ia.instrucoes': { ativas: true, texto: 'x' } } });
    const desconhecido = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'ia.campoInexistente': 'x' } });
    assert.equal(oculto.status, 400, JSON.stringify(oculto.corpo));
    assert.equal(desconhecido.status, 400);
    const forma = (c) => ({ codigo: c.codigo, mensagem: c.mensagem, campos: (c.campos ?? []).map((x) => x.mensagem) });
    assert.deepEqual(forma(oculto.corpo), forma(desconhecido.corpo));
  });

  it('consumo em reais saiu da v2 (tela cortada): /token-usage responde não encontrado; a gravação do consumo continua', async () => {
    // docs/fundacao.md, seção 4.1 "Consumo em reais": sai a leitura, fica a gravação em token_audits.
    assert.equal((await gestor.get(`/token-usage?agenteId=${agenteId}`)).status, 404);
    const { rows } = await banco.query("SELECT count(*)::int AS n FROM token_audits WHERE agent_id = $1 AND modo::text = 'TESTE'", [agenteId]);
    assert.ok(rows[0].n >= 2, `esperava o consumo das mensagens de teste gravado, veio ${rows[0].n}`);
  });

  it('a conta Upp não vê o agente do cliente nem usa o chat de teste (403)', async () => {
    assert.equal((await upp.get(`/agents/${agenteId}`)).status, 403);
    assert.equal((await upp.post(`/agents/${agenteId}/test/messages`, { mensagem: 'oi' })).status, 403);
  });
});
