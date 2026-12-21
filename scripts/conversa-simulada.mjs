// Conversa de ponta a ponta pelo canal simulado: webhook -> fila -> worker -> motor (demonstração) -> envio simulado.
// Nada sai da máquina: só roda com a API em modo demonstração e o motor em demonstração, os dois em 127.0.0.1.
//
// Pré-requisitos: banco (npm run banco:subir, npm run banco:preparar), API com o worker ligado (npm run api) e o motor
// (npm run motor; no Windows sem `uv run`, ver motor/README.md). Uso: npm run conversa:simulada
//
// O que faz: a conta Demo Alfa cria um agente com uma base de perguntas e respostas, testa e publica; a conta Upp gera
// o webhook com o canal simulado; o "contato" manda três mensagens na mesma conversa; para cada uma o script espera o
// envio simulado e confere a fila, o rastro da execução e a ausência de falhas no banco. No fim arquiva o agente e a base.
// Sai com código 1 se algo não bater.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPANY, definirHorarioEquipe, exigirApi, lerEnv, revisaoDoRascunho, URL_API } from './aceite/ajudantes.mjs';
import { entrarAlfa, entrarUpp } from './aceite/ajudantes-acesso.mjs';

const env = lerEnv();
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const pg = createRequire(join(raiz, 'painel', 'api', 'package.json'))('pg');
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const sufixo = randomBytes(4).toString('hex');
const CONVERSA = `conv-ponta-${sufixo}`;

const FAQ = [
  { pergunta: 'Qual o prazo de entrega do plano Aurora?', resposta: 'O plano Aurora é entregue em 3 dias úteis.' },
  { pergunta: 'Quanto tempo dura a garantia estendida?', resposta: 'A garantia estendida dura 12 meses a partir da entrega.' },
];
const ROTEIRO = [
  { texto: 'Qual o prazo de entrega do plano Aurora?', espera: '3 dias úteis' },
  { texto: 'E a garantia estendida, quanto tempo dura?', espera: '12 meses' },
  { texto: 'Vocês vendem passagens aéreas?', espera: 'Não tenho essa informação' },
];

function passo(msg) {
  console.log(`- ${msg}`);
}

async function main() {
  await exigirApi();
  const upp = await entrarUpp();
  const alfa = await entrarAlfa();

  // Trava: sem demonstração na API e no motor, o script não envia nada.
  const ambiente = await upp.get('/ambiente');
  assert.equal(ambiente.corpo?.modo, 'demonstracao', 'a API não está em modo demonstração: o script não roda');
  const motor = await fetch(`${env.MOTOR_URL ?? 'http://127.0.0.1:8100'}/saude`).then((r) => r.json());
  assert.equal(motor.modo, 'demonstracao', 'o motor não está em modo demonstração: o script não roda');
  for (const [nome, url] of [['MOTOR_URL', env.MOTOR_URL], ['API', URL_API]]) {
    if (url) assert.match(new URL(url).hostname, /^(127\.0\.0\.1|localhost|\[::1\])$/, `${nome} precisa ser local`);
  }
  passo(`API (${URL_API}) e motor em demonstração, em 127.0.0.1`);

  const banco = new pg.Client({ connectionString: env.DATABASE_URL_DONO });
  await banco.connect();
  let agenteId = null;
  let baseId = null;
  try {
    // 1. Agente com base de conhecimento, testado e publicado (conta Demo Alfa).
    const perfil = (await alfa.get('/profiles')).corpo.itens.find((p) => p.nome === 'Atendimento geral');
    const a = await alfa.post('/agents', { perfilId: perfil.id, nome: `Conversa simulada ${sufixo}` });
    assert.equal(a.status, 201, `criar agente: ${JSON.stringify(a.corpo)}`);
    agenteId = a.corpo.id;
    const b = await alfa.post('/knowledge-bases', { nome: `Base conversa simulada ${sufixo}`, tipo: 'FAQ', descricao: '' });
    assert.ok([200, 201].includes(b.status), `criar base: ${JSON.stringify(b.corpo)}`);
    baseId = b.corpo.id ?? b.corpo.base?.id;
    for (const f of FAQ) {
      const r = await alfa.post(`/knowledge-bases/${baseId}/items/faq`, f);
      assert.ok([200, 201, 202].includes(r.status), `item da base: ${JSON.stringify(r.corpo)}`);
    }
    for (let i = 0; i < 100; i++) {
      const itens = (await alfa.get(`/knowledge-bases/${baseId}`)).corpo.itens ?? [];
      if (itens.length === FAQ.length && itens.every((x) => x.status === 'PRONTO')) break;
      await esperar(300);
    }
    const rascunho = (await alfa.get(`/agents/${agenteId}`)).corpo;
    const v = await alfa.put(`/agents/${agenteId}/knowledge`, { vinculos: [{ baseId }], revisaoBase: rascunho.revisaoRascunho });
    assert.equal(v.status, 200, `vincular base: ${JSON.stringify(v.corpo)}`);
    await definirHorarioEquipe(alfa, agenteId); // publicar também exige o horário da equipe
    // EMP-5: publicar o agente exige os dados da empresa publicados ao menos uma vez (dados fictícios).
    const empresa = (await alfa.get('/tenants/atual/empresa')).corpo;
    if (!empresa.publicada) {
      const g = await alfa.patch('/tenants/atual/empresa', { revisaoBase: empresa.rascunho.revisao, razaoSocial: 'Demo Alfa Comércio Ltda', nomeFantasia: 'Demo Alfa Comércio', cnpj: '11222333000181' });
      assert.equal(g.status, 200, `dados da empresa: ${JSON.stringify(g.corpo)}`);
      const pe = await alfa.post('/tenants/atual/empresa/publish', { nota: 'Conversa simulada de ponta a ponta' });
      assert.ok([200, 201].includes(pe.status), `publicar a empresa: ${JSON.stringify(pe.corpo)}`);
    }
    const t = await alfa.post(`/agents/${agenteId}/test/messages`, { mensagem: FAQ[0].pergunta });
    assert.equal(t.status, 200, `chat de teste: ${JSON.stringify(t.corpo)}`);
    const p = await alfa.post(`/agents/${agenteId}/publish`, { nota: 'Conversa simulada de ponta a ponta', revisaoBase: await revisaoDoRascunho(alfa, agenteId) });
    assert.ok([200, 201].includes(p.status), `publicar: ${JSON.stringify(p.corpo)}`);
    passo(`agente ${agenteId} publicado com a base ${baseId} (${FAQ.length} perguntas)`);

    // 2. Webhook com o canal simulado (só a conta Upp gera; só existe em demonstração).
    const wh = await upp.post(`/tenants/${COMPANY.alfa}/agents/${agenteId}/webhook`, { canalTipo: 'simulado' });
    assert.equal(wh.status, 200, `gerar webhook: ${JSON.stringify(wh.corpo)}`);
    passo('webhook do agente gerado com o canal simulado');

    // 3. A conversa: cada mensagem entra pelo webhook e a resposta sai pelo canal simulado.
    const contato = { id: `ct-${sufixo}`, nome: 'Contato da conversa simulada', telefone: '+5511999990000' };
    let enviados = 0;
    for (const [i, turno] of ROTEIRO.entries()) {
      const mensagemId = `msg-ponta-${i + 1}-${sufixo}`;
      const r = await fetch(`${URL_API}${wh.corpo.caminho}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversaId: CONVERSA, contato, mensagem: { id: mensagemId, texto: turno.texto, tipo: 'texto' }, recebidoEm: new Date().toISOString() }),
      });
      assert.equal(r.status, 202, `webhook da mensagem ${i + 1}: ${r.status}`);
      let novos = [];
      for (let k = 0; k < 150 && novos.length === 0; k++) {
        await esperar(200);
        const lista = (await alfa.get('/simulador/envios')).corpo.itens.filter((e) => e.conversaId === CONVERSA);
        novos = lista.slice(enviados);
      }
      assert.ok(novos.length > 0, `sem resposta para a mensagem ${i + 1} em 30 s`);
      enviados += novos.length;
      const resposta = novos.map((e) => e.texto).join(' / ');
      console.log(`  contato: ${turno.texto}`);
      console.log(`  agente:  ${resposta}`);
      assert.ok(resposta.includes(turno.espera), `a resposta ${i + 1} devia conter "${turno.espera}"`);
    }

    // 4. Conferência no banco: fila concluída, uma execução de produção por mensagem, nenhuma falha.
    await esperar(500);
    const jobs = await banco.query(
      `SELECT tipo, status::text AS status, count(*)::int AS n FROM jobs
        WHERE tenant_id = $1 AND agente_id = $2 GROUP BY 1, 2 ORDER BY 1, 2`,
      [COMPANY.alfa, agenteId],
    );
    const execucoes = await banco.query(
      `SELECT count(*)::int AS n FROM execution_traces WHERE tenant_id = $1 AND agent_id = $2 AND conversa_id = $3`,
      [COMPANY.alfa, agenteId, CONVERSA],
    );
    const falhas = await banco.query(`SELECT count(*)::int AS n FROM failed_messages WHERE tenant_id = $1 AND agent_id = $2`, [COMPANY.alfa, agenteId]);
    console.log('  fila:', jobs.rows.map((j) => `${j.tipo} ${j.status} x${j.n}`).join('; '));
    assert.ok(jobs.rows.length > 0, 'nenhum job do agente na fila');
    assert.ok(jobs.rows.every((j) => j.status === 'CONCLUIDO'), 'há job da conversa fora de CONCLUIDO');
    assert.equal(execucoes.rows[0].n, ROTEIRO.length, 'esperava uma execução do motor por mensagem');
    assert.equal(falhas.rows[0].n, 0, 'há mensagem em falha');
    passo(`${ROTEIRO.length} mensagens, ${enviados} envios simulados, ${execucoes.rows[0].n} execuções do motor, nenhuma falha`);
  } finally {
    if (agenteId) await alfa.post(`/agents/${agenteId}/archive`, {}).catch(() => undefined);
    if (baseId) await alfa.post(`/knowledge-bases/${baseId}/archive`, {}).catch(() => undefined);
    await banco.end();
  }
  console.log('Conversa de ponta a ponta: OK');
}

main().catch((e) => {
  console.error(`Conversa de ponta a ponta: FALHOU\n${e.message}`);
  process.exit(1);
});
