// Aceite do atendimento (Lote 3B, webhook por agente): webhook -> fila -> motor Python (demonstração) -> envio simulado.
// O webhook é `POST /webhooks/agent/:webhookId` sem segredo nem cabeçalho de autenticação: o webhookId (uuid aleatório) no caminho é a credencial.
// Só a conta Upp gera o webhook (canal `simulado`, só em demonstração). Entrada real por link assinado.
// Arquiva agentes e bases criados, mesmo se o teste falhar.
// Variáveis: ACEITE_API_URL (a API sob teste).
// O canal simulado guarda o que "enviou" na memória de CADA processo, e qualquer API ligada ao mesmo banco com o
// worker ativo pode pegar o job de envio. Por isso a verificação principal lê o job `canais.enviar_mensagem`
// (payload do envio) no banco, que vale para qualquer processo. Cada teste usa conversas e mensagens com sufixo
// próprio, para um job de outra execução ou de outro worker não contaminar a contagem.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { COMPANY, consultarAuditoria, definirHorarioEquipe, exigirApi, lerEnv, revisaoDoRascunho, URL_API } from './ajudantes.mjs';
import { entrarAlfa, entrarBeta, entrarUpp, esperarAuditoria, sufixoUnico } from './ajudantes-acesso.mjs';

const env = lerEnv();
const requirePainel = createRequire(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'painel', 'api', 'package.json'));
const FATO_ALFA = 'O plano Aurora é entregue em 3 dias úteis.';
const PERGUNTA_ALFA = 'Qual o prazo de entrega do plano Aurora?';
const FATO_BETA = 'A garantia Borealis dura 12 meses.';
const PERGUNTA_BETA = 'Qual a duração da garantia Borealis?';
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

describe('atendimento: webhook por agente, fila, motor e envio (F10)', () => {
  const sufixo = sufixoUnico();
  const GATILHO = `aceite_segurar_envio_${sufixo}`;
  const limpeza = []; // { cliente, agenteId, baseId }
  let upp;
  let alfa;
  let beta;
  let banco;
  let agenteAlfa;
  let agenteBeta;
  let whAlfa; // { caminho }
  let whBeta;

  const ip = () => `198.51.100.${1 + (randomBytes(1)[0] % 254)}`;
  async function webhook(caminho, corpo, cabecalhos = {}) {
    const r = await fetch(`${URL_API}${caminho}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip(), ...cabecalhos },
      body: JSON.stringify(corpo),
    });
    const texto = await r.text();
    return { status: r.status, texto };
  }
  const evento = (conversaId, id, texto, tipo = 'texto') => ({
    conversaId, contato: { id: `ct-${sufixo}`, nome: 'Contato do aceite', telefone: '+5511999990000' },
    mensagem: { id, texto, tipo }, recebidoEm: new Date().toISOString(),
  });
  /** Envios (jobs de envio) gravados no banco: independem de qual processo os executou. */
  async function envios(tenantId) {
    const r = await banco.query(
      `SELECT j.payload->>'conversaId' AS "conversaId", j.payload->>'texto' AS texto, j.chave_idempotencia AS chave
         FROM jobs j WHERE j.tipo = 'canais.enviar_mensagem' AND j.tenant_id = $1 ORDER BY j.criado_em`,
      [tenantId],
    );
    return r.rows;
  }
  /**
   * Espera o envio da conversa e devolve o texto. O texto do job é apagado ao concluir (dado sensível) e qualquer
   * API ligada ao mesmo banco (inclusive a de desenvolvimento, em outra porta) pode executar o job. Por isso, durante
   * o teste, um gatilho temporário no banco adia os envios destas conversas (`executar_apos` no futuro); o teste lê
   * o texto e libera o job. O resultado não depende de qual processo o executa.
   */
  async function esperarEnvio(tenantId, conversaId, ms = 30_000) {
    const fim = Date.now() + ms;
    while (Date.now() < fim) {
      const achado = await banco.query(
        `SELECT id, payload->>'conversaId' AS "conversaId", payload->>'texto' AS texto, chave_idempotencia AS chave
           FROM jobs WHERE tipo = 'canais.enviar_mensagem' AND tenant_id = $1 AND payload->>'conversaId' = $2`,
        [tenantId, conversaId],
      );
      if (achado.rows.length) {
        await banco.query(`UPDATE jobs SET executar_apos = now() WHERE id = ANY($1::uuid[]) AND status = 'PENDENTE'`, [achado.rows.map((x) => x.id)]);
        return achado.rows;
      }
      await esperar(100);
    }
    return [];
  }

  /** Cria, testa e publica um agente (opcionalmente sem publicar) e devolve o id. */
  async function prepararAgente(gestor, { nome, pergunta, fato, publicar = true, assinarComo = null, semMensagemDeProblema = false }) {
    const perfil = (await gestor.get('/profiles')).corpo.itens.find((p) => p.nome === 'Atendimento geral');
    const a = await gestor.post('/agents', { perfilId: perfil.id, nome });
    assert.equal(a.status, 201, JSON.stringify(a.corpo));
    const agenteId = a.corpo.id;
    // Agente como os publicados antes do PR #50: mensagem de problema vazia. O editor não deixa mais salvar vazio; aqui o rascunho é esvaziado
    // direto no banco ANTES de testar e publicar, e a versão nasce assim (agent_versions é imutável e nunca é tocada).
    if (semMensagemDeProblema) await banco.query(`UPDATE agents SET rascunho = jsonb_set(rascunho, '{problemas,mensagem}', '""'::jsonb) WHERE id = $1`, [agenteId]);
    if (assinarComo) {
      const d = (await gestor.get(`/agents/${agenteId}`)).corpo;
      const r = await gestor.patch(`/agents/${agenteId}/draft`, { patch: { 'identidade.assinar': true, 'identidade.nome': assinarComo }, revisaoBase: d.revisaoRascunho });
      assert.equal(r.status, 200, JSON.stringify(r.corpo));
    }
    const item = { cliente: gestor, agenteId, baseId: null };
    limpeza.push(item);
    if (!publicar) return agenteId;
    const b = await gestor.post('/knowledge-bases', { nome: `Base ${nome}`, tipo: 'FAQ', descricao: '' });
    assert.ok([200, 201].includes(b.status), JSON.stringify(b.corpo));
    item.baseId = b.corpo.id ?? b.corpo.base?.id;
    const f = await gestor.post(`/knowledge-bases/${item.baseId}/items/faq`, { pergunta, resposta: fato });
    assert.ok([200, 201, 202].includes(f.status), JSON.stringify(f.corpo));
    for (let i = 0; i < 100; i++) {
      const r = await gestor.get(`/knowledge-bases/${item.baseId}`);
      if (r.corpo.itens?.[0]?.status === 'PRONTO') break;
      await esperar(300);
    }
    await definirHorarioEquipe(gestor, agenteId);
    const base0 = (await gestor.get(`/agents/${agenteId}`)).corpo;
    const vinc = await gestor.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId: item.baseId }], revisaoBase: base0.revisaoRascunho });
    assert.equal(vinc.status, 200, JSON.stringify(vinc.corpo));
    // EMP-5: publicar o agente exige os dados da empresa publicados ao menos uma vez (dados fictícios).
    const empresa = (await gestor.get('/tenants/atual/empresa')).corpo;
    if (!empresa.publicada) {
      const g = await gestor.patch('/tenants/atual/empresa', { revisaoBase: empresa.rascunho.revisao, razaoSocial: 'Aceite Comércio Ltda', nomeFantasia: 'Aceite', cnpj: '11222333000181' });
      assert.equal(g.status, 200, JSON.stringify(g.corpo));
      const pe = await gestor.post('/tenants/atual/empresa/publish', { nota: 'Aceite de atendimento' });
      assert.ok([200, 201].includes(pe.status), JSON.stringify(pe.corpo));
    }
    const t = await gestor.post(`/agents/${agenteId}/test/messages`, { mensagem: pergunta });
    assert.equal(t.status, 200, JSON.stringify(t.corpo));
    assert.equal(t.corpo.testeValido, true);
    const p = await gestor.post(`/agents/${agenteId}/publish`, { nota: 'Aceite de atendimento', revisaoBase: await revisaoDoRascunho(gestor, agenteId) });
    assert.ok([200, 201].includes(p.status), JSON.stringify(p.corpo));
    return agenteId;
  }

  /** A Upp gera o webhook do agente com o canal simulado (só existe em demonstração). */
  async function gerarWebhook(tenantId, agenteId, corpo = { canalTipo: 'simulado' }) {
    const g = await upp.post(`/tenants/${tenantId}/agents/${agenteId}/webhook`, corpo);
    assert.equal(g.status, 200, JSON.stringify(g.corpo));
    return g.corpo;
  }

  before(async () => {
    await exigirApi();
    upp = await entrarUpp();
    alfa = await entrarAlfa();
    beta = await entrarBeta();
    const pg = requirePainel('pg');
    banco = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
    await banco.connect();
    await banco.query(`DROP TRIGGER IF EXISTS ${GATILHO} ON jobs`);
    await banco.query(`CREATE OR REPLACE FUNCTION ${GATILHO}_fn() RETURNS trigger LANGUAGE plpgsql AS $f$
      BEGIN
        IF NEW.tipo = 'canais.enviar_mensagem' AND NEW.payload->>'conversaId' LIKE '%-${sufixo}' THEN
          NEW.executar_apos := now() + interval '10 minutes';
        END IF;
        RETURN NEW;
      END $f$`);
    await banco.query(`CREATE TRIGGER ${GATILHO} BEFORE INSERT ON jobs FOR EACH ROW EXECUTE FUNCTION ${GATILHO}_fn()`);
    agenteAlfa = await prepararAgente(alfa, { nome: `Aceite atend alfa ${sufixo}`, pergunta: PERGUNTA_ALFA, fato: FATO_ALFA });
    agenteBeta = await prepararAgente(beta, { nome: `Aceite atend beta ${sufixo}`, pergunta: PERGUNTA_BETA, fato: FATO_BETA });
    whAlfa = await gerarWebhook(COMPANY.alfa, agenteAlfa);
    whBeta = await gerarWebhook(COMPANY.beta, agenteBeta);
  });

  after(async () => {
    await banco?.query(`DROP TRIGGER IF EXISTS ${GATILHO} ON jobs`).catch(() => undefined);
    await banco?.query(`UPDATE jobs SET executar_apos = now() WHERE tipo = 'canais.enviar_mensagem' AND status = 'PENDENTE' AND payload->>'conversaId' LIKE $1`, [`%-${sufixo}`]).catch(() => undefined);
    await banco?.query(`DROP FUNCTION IF EXISTS ${GATILHO}_fn()`).catch(() => undefined);
    await banco?.end().catch(() => undefined);
    for (const { cliente, agenteId, baseId } of limpeza) {
      if (agenteId) await cliente.post(`/agents/${agenteId}/archive`, {}).catch(() => undefined);
      if (baseId) await cliente.post(`/knowledge-bases/${baseId}/archive`, {}).catch(() => undefined);
    }
  });

  it('webhook válido: 202 rápido e a resposta do agente vira um envio', async () => {
    const t0 = Date.now();
    const r = await webhook(whAlfa.caminho, evento(`conv-a1-${sufixo}`, `msg-a1-${sufixo}`, PERGUNTA_ALFA));
    assert.equal(r.status, 202, r.texto);
    assert.ok(Date.now() - t0 < 3000, 'o webhook precisa responder rápido');
    const e = await esperarEnvio(COMPANY.alfa, `conv-a1-${sufixo}`);
    assert.equal(e.length, 1, 'esperava exatamente uma resposta');
    assert.ok(e[0].texto.includes('3 dias úteis'), e[0].texto);
    assert.equal(e[0].chave, `envio:resp:msg-a1-${sufixo}`);
  });

  it('reentrega do mesmo mensagem.id não duplica a resposta', async () => {
    const corpo = evento(`conv-a2-${sufixo}`, `msg-a2-${sufixo}`, PERGUNTA_ALFA);
    for (let i = 0; i < 3; i++) assert.equal((await webhook(whAlfa.caminho, corpo)).status, 202);
    await esperarEnvio(COMPANY.alfa, `conv-a2-${sufixo}`);
    await esperar(4000);
    assert.equal((await envios(COMPANY.alfa)).filter((e) => e.conversaId === `conv-a2-${sufixo}`).length, 1);
  });

  it('sem cabeçalho de segredo aceita (o cabeçalho antigo é ignorado); webhook inexistente: 401 genérico', async () => {
    const corpo = evento(`conv-401-${sufixo}`, `msg-401-${sufixo}`, 'oi');
    assert.equal((await webhook(whAlfa.caminho, evento(`conv-hdr-${sufixo}`, `msg-hdr-${sufixo}`, 'oi'), { 'X-Upp-Webhook-Segredo': 'qualquer-coisa' })).status, 202, 'cabeçalho antigo ignorado');
    const inexistente = await webhook(`/webhooks/agent/${randomUUID()}`, corpo);
    const outro = await webhook(`/webhooks/agent/${randomUUID()}`, corpo);
    assert.equal(inexistente.status, 401);
    assert.equal(inexistente.texto, outro.texto, 'a recusa não revela se o webhook existe');
    // Formato inválido e a rota antiga por empresa: nunca aceitam.
    for (const caminho of ['/webhooks/agent/nao-e-uuid', `/webhooks/agent/${'x'.repeat(200)}`]) {
      assert.equal((await webhook(caminho, corpo)).status, 401, caminho.slice(0, 30));
    }
    assert.equal((await webhook(`/webhooks/simulado/${COMPANY.alfa}`, corpo)).status, 404, 'a rota por empresa foi removida');
    await esperar(1500);
    assert.equal((await envios(COMPANY.alfa)).filter((e) => e.conversaId === `conv-401-${sufixo}`).length, 0);
    assert.equal((await webhook(whAlfa.caminho, { lixo: true })).status, 400);
  });

  it('agente não publicado: 202, nenhuma resposta e auditoria atendimento.sem_agente (uma vez na janela)', async (t) => {
    const rascunho = await prepararAgente(alfa, { nome: `Aceite atend rascunho ${sufixo}`, pergunta: 'x', fato: 'y', publicar: false });
    const wh = await gerarWebhook(COMPANY.alfa, rascunho);
    const conv = `conv-sem-${sufixo}`;
    for (const n of [1, 2]) assert.equal((await webhook(wh.caminho, evento(conv, `msg-sem-${n}-${sufixo}`, 'Olá'))).status, 202);
    const achado = await esperarAuditoria(upp, { tipo: 'atendimento.sem_agente' }, (i) => i.mudancas?.agenteId === rascunho, 40);
    assert.ok(achado, 'auditoria atendimento.sem_agente não encontrada');
    await esperar(1500);
    const todas = await consultarAuditoria({ tipo: 'atendimento.sem_agente' });
    assert.equal(todas.filter((i) => i.mudancas?.agenteId === rascunho).length, 1, 'sem inundar a auditoria');
    assert.equal((await envios(COMPANY.alfa)).filter((e) => e.conversaId === conv).length, 0);
    // Libera a vaga (o limite de agentes da Demo Alfa é pequeno) para os casos seguintes.
    await alfa.post(`/agents/${rascunho}/archive`, {});
  });

  it('trocar o caminho derruba o antigo; `rotacionar` no corpo dá 400; revogar o webhook dá 401 igual a inexistente', async () => {
    const temp = await prepararAgente(beta, { nome: `Aceite atend rot ${sufixo}`, pergunta: 'x', fato: 'y', publicar: false });
    const wh = await gerarWebhook(COMPANY.beta, temp);
    assert.equal(wh.segredo, undefined, 'a resposta não traz segredo');
    const corpo = evento(`conv-rot-${sufixo}`, `msg-rot-${sufixo}`, 'Olá');
    assert.equal((await webhook(wh.caminho, corpo)).status, 202);
    assert.equal((await upp.post(`/tenants/${COMPANY.beta}/agents/${temp}/webhook`, { rotacionar: 'segredo' })).status, 400, 'campo descontinuado');
    const novo = await gerarWebhook(COMPANY.beta, temp, {});
    assert.notEqual(novo.caminho, wh.caminho, 'gerar de novo troca o caminho');
    assert.equal((await webhook(wh.caminho, corpo)).status, 401, 'o caminho antigo deixou de valer');
    assert.equal((await webhook(novo.caminho, corpo)).status, 202);
    assert.equal((await upp.delete(`/tenants/${COMPANY.beta}/agents/${temp}/webhook`)).status, 204);
    assert.equal((await webhook(novo.caminho, corpo)).status, 401, 'revogado');
  });

  it('duas empresas: a beta não recebe conteúdo da base da alfa e responde com a própria base', async () => {
    const fora = await webhook(whBeta.caminho, evento(`conv-b1-${sufixo}`, `msg-b1-${sufixo}`, PERGUNTA_ALFA));
    assert.equal(fora.status, 202);
    const resposta = await esperarEnvio(COMPANY.beta, `conv-b1-${sufixo}`);
    assert.equal(resposta.length, 1);
    console.log(`    [observado] beta perguntada sobre fato da alfa: "${resposta[0].texto}"`);
    assert.ok(!resposta[0].texto.includes('Aurora') && !resposta[0].texto.includes('3 dias'), 'vazou conteúdo da base da alfa');

    assert.equal((await webhook(whBeta.caminho, evento(`conv-b2-${sufixo}`, `msg-b2-${sufixo}`, PERGUNTA_BETA))).status, 202);
    const propria = await esperarEnvio(COMPANY.beta, `conv-b2-${sufixo}`);
    assert.ok(propria[0].texto.includes('12 meses'), propria[0]?.texto);
    // A empresa alfa não enxerga os envios da beta.
    const daAlfa = await envios(COMPANY.alfa);
    assert.ok(!daAlfa.some((e) => e.conversaId.startsWith('conv-b')));
  });

  it('mensagem não textual: mensagem de problemas ao contato (padrão seguro, sem motor)', async () => {
    const r = await webhook(whAlfa.caminho, evento(`conv-aud-${sufixo}`, `msg-aud-${sufixo}`, '', 'audio'));
    assert.equal(r.status, 202);
    const e = await esperarEnvio(COMPANY.alfa, `conv-aud-${sufixo}`);
    assert.equal(e.length, 1);
    assert.ok(e[0].texto.length > 0);
  });

  it('agente publicado com a mensagem de problema vazia: o contato recebe o texto padrão do modelo; versões, snapshots e revisões não mudam', async () => {
    const agente = await prepararAgente(alfa, { nome: `Aceite sem msg problema ${sufixo}`, pergunta: PERGUNTA_ALFA, fato: FATO_ALFA, semMensagemDeProblema: true });
    const v = await banco.query(`SELECT config->'problemas'->>'mensagem' AS m FROM agent_versions WHERE agent_id = $1`, [agente]);
    assert.equal(v.rows.length, 1);
    assert.equal(v.rows[0].m.trim(), '', 'a versão publicada guardou a mensagem vazia');
    const padrao = (await banco.query(`SELECT p.padroes->'problemas'->>'mensagem' AS m FROM agents a JOIN agent_profiles p ON p.id = a.profile_id WHERE a.id = $1`, [agente])).rows[0].m;
    assert.ok(padrao && padrao.trim(), 'o modelo do seed tem texto padrão de mensagem de problema');
    const wh = await gerarWebhook(COMPANY.alfa, agente);
    const marca = async () => (await banco.query(
      `SELECT (SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x.id), '')) FROM agent_versions x WHERE x.agent_id = $1) AS versoes,
              (SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x.id), '')) FROM test_snapshots x WHERE x.agent_id = $1) AS snapshots,
              (SELECT md5(coalesce(string_agg(x::text, '|' ORDER BY x.id), '')) FROM draft_revisions x WHERE x.agent_id = $1) AS revisoes`,
      [agente],
    )).rows[0];
    const antes = await marca();
    // Mensagem sem texto (áudio): vai direto para a mensagem de problemas, sem motor.
    const r = await webhook(wh.caminho, evento(`conv-semmsg-${sufixo}`, `msg-semmsg-${sufixo}`, '', 'audio'));
    assert.equal(r.status, 202);
    const e = await esperarEnvio(COMPANY.alfa, `conv-semmsg-${sufixo}`);
    assert.equal(e.length, 1);
    assert.equal(e[0].texto, padrao.trim());
    const auditoria = await consultarAuditoria({ tipo: 'atendimento.nao_textual', tenantId: COMPANY.alfa });
    const ev = auditoria.find((x) => x.entidadeId === agente);
    assert.equal(ev?.mudancas?.origemProblema, 'padrao_do_modelo');
    assert.ok(!JSON.stringify(ev).includes(padrao.trim()), 'a auditoria não leva o texto enviado');
    assert.deepEqual(await marca(), antes);
  });

  it('resposta de vários parágrafos: chega como várias mensagens, em ordem, encadeadas, com a assinatura só na primeira', async (t) => {
    const P1 = 'Primeiro a apresentação da assinatura Centauro.';
    const P2 = 'O valor é 59 reais por mês.';
    const P3 = 'Mais detalhes em https://exemplo.com/centauro para consulta.';
    const pergunta = 'Centauro assinatura valor detalhes?';
    const agente = await prepararAgente(alfa, { nome: `Aceite atend partes ${sufixo}`, pergunta, fato: `${P1}\n\n${P2}\n\n${P3}`, assinarComo: 'Bia' });
    const wh = await gerarWebhook(COMPANY.alfa, agente);
    const conversa = `conv-seq-${sufixo}`;
    const msg = `msg-seq-${sufixo}`;
    const r = await webhook(wh.caminho, evento(conversa, msg, pergunta));
    assert.equal(r.status, 202, r.texto);
    const base = `envio:resp:${msg}`;
    const textos = [];
    for (let i = 0; i < 3; i++) {
      const chave = i === 0 ? base : `envio:seq:${i}:resp:${msg}`;
      // O job `i+1` só existe depois de a parte `i` ser enviada (encadeado): esperar a liberação antes da próxima.
      const fim = Date.now() + 30_000;
      let job;
      while (Date.now() < fim && !job) {
        job = (await banco.query(`SELECT id, status, payload->>'texto' AS texto FROM jobs WHERE tipo = 'canais.enviar_mensagem' AND tenant_id = $1 AND chave_idempotencia = $2`, [COMPANY.alfa, chave])).rows[0];
        if (!job) await esperar(100);
      }
      assert.ok(job, `o job da parte ${i + 1} deveria existir (${chave})`);
      if (i > 0) assert.equal(textos.length, i, 'a parte seguinte só nasce depois da anterior');
      textos.push(job.texto);
      await banco.query(`UPDATE jobs SET executar_apos = now() WHERE id = $1 AND status = 'PENDENTE'`, [job.id]);
      // Espera esta parte terminar antes de olhar a próxima.
      for (let k = 0; k < 100; k++) {
        const st = (await banco.query('SELECT status FROM jobs WHERE id = $1', [job.id])).rows[0]?.status;
        if (st && st !== 'PENDENTE' && st !== 'EXECUTANDO') break;
        await esperar(100);
      }
    }
    assert.ok(textos[0].startsWith('*Bia:*\n'), textos[0]);
    assert.ok(textos[0].includes(P1), textos[0]);
    assert.ok(textos[1].includes(P2) && !textos[1].includes('*Bia:*'), textos[1]);
    assert.ok(textos[2].includes(P3) && !textos[2].includes('*Bia:*'), textos[2]);
    const chaves = (await envios(COMPANY.alfa)).filter((e) => e.conversaId === conversa).map((e) => e.chave);
    assert.deepEqual(chaves, [base, `envio:seq:1:resp:${msg}`, `envio:seq:2:resp:${msg}`]);
    // Reentrega do mesmo evento não recomeça a sequência.
    assert.equal((await webhook(wh.caminho, evento(conversa, msg, pergunta))).status, 202);
    await esperar(1500);
    assert.equal((await envios(COMPANY.alfa)).filter((e) => e.conversaId === conversa).length, 3);
  });

  it('o simulador de envios é da conta de cliente; a conta Upp recebe 403', async () => {
    assert.equal((await upp.get('/simulador/envios')).status, 403);
    const r = await alfa.get('/simulador/envios');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.corpo.itens));
    // O histórico do canal simulado é por processo: se o worker desta API enviou, a resposta aparece aqui.
    console.log(`    [observado] /simulador/envios desta API listou ${r.corpo.itens.length} envio(s) de demo-alfa`);
  });
});
