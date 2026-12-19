import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preVoo, avisosDoPreVoo } from '../src/prevoo.mjs';

const CHAVE = ['chave', 'falsa', 'para', 'teste', '1234567890'].join('-');

/** fetch falso: `respostas` é uma função (corpo do pedido, nº da chamada) → { status, json } ou um erro para lançar. */
function fetchFalso(respostas) {
  const chamadas = [];
  const fn = async (url, init) => {
    const corpo = JSON.parse(init.body);
    chamadas.push({ url, corpo, init });
    const r = respostas(corpo, chamadas.length);
    if (r instanceof Error) throw r;
    return { ok: r.status >= 200 && r.status < 300, status: r.status, text: async () => JSON.stringify(r.json ?? {}) };
  };
  fn.chamadas = chamadas;
  return fn;
}

const ok = { status: 200, json: { status: 'completed', output: [] } };
const recusa = (mensagem, code = 'model_not_found', status = 404) => ({ status, json: { error: { message: mensagem, code } } });

test('pré-voo: tudo aceito, uma chamada por configuração, sem guardar no provedor', async () => {
  const configs = [{ modelo: 'gpt-6-luna', esforco: 'low' }, { modelo: 'gpt-6-luna', esforco: 'high' }];
  const f = fetchFalso(() => ok);
  const r = await preVoo(CHAVE, configs, { fetch: f, esperas: [] });
  assert.deepEqual(r.aceitas, configs);
  assert.deepEqual(r.recusadas, []);
  assert.equal(f.chamadas.length, 2);
  assert.equal(f.chamadas[0].url, 'https://api.openai.com/v1/responses');
  assert.equal(f.chamadas[0].corpo.store, false);
  assert.equal(f.chamadas[0].corpo.model, 'gpt-6-luna');
  assert.deepEqual(f.chamadas[1].corpo.reasoning, { effort: 'high' });
  assert.ok(f.chamadas[0].corpo.max_output_tokens > 0);
  assert.equal(f.chamadas[0].init.headers.Authorization, `Bearer ${CHAVE}`);
});

test('pré-voo: configuração sem esforço não manda "reasoning"', async () => {
  const f = fetchFalso(() => ok);
  await preVoo(CHAVE, [{ modelo: 'gpt-4.1', esforco: null }], { fetch: f, esperas: [] });
  assert.equal('reasoning' in f.chamadas[0].corpo, false);
});

test('pré-voo: modelo recusado sai da grade com o motivo do provedor', async () => {
  const configs = [{ modelo: 'gpt-6.2-sol', esforco: 'low' }, { modelo: 'gpt-x-inexistente', esforco: 'low' }];
  const f = fetchFalso((c) => (c.model === 'gpt-x-inexistente' ? recusa('The model `gpt-x-inexistente` does not exist.') : ok));
  const r = await preVoo(CHAVE, configs, { fetch: f, esperas: [] });
  assert.deepEqual(r.aceitas, [configs[0]]);
  assert.equal(r.recusadas.length, 1);
  assert.equal(r.recusadas[0].modelo, 'gpt-x-inexistente');
  assert.equal(r.recusadas[0].esforco, 'low');
  assert.match(r.recusadas[0].motivo, /404/);
  assert.match(r.recusadas[0].motivo, /does not exist/);
});

test('pré-voo: esforço recusado tira só aquela combinação', async () => {
  const configs = [{ modelo: 'gpt-6-luna', esforco: 'low' }, { modelo: 'gpt-6-luna', esforco: 'high' }];
  const f = fetchFalso((c) => (c.reasoning?.effort === 'high' ? recusa("Unsupported value: 'reasoning.effort'.", 'unsupported_value', 400) : ok));
  const r = await preVoo(CHAVE, configs, { fetch: f, esperas: [] });
  assert.deepEqual(r.aceitas, [configs[0]]);
  assert.deepEqual(r.recusadas.map((x) => [x.modelo, x.esforco]), [['gpt-6-luna', 'high']]);
  assert.match(r.recusadas[0].motivo, /400 unsupported_value/);
});

test('pré-voo: motivo cortado em 200 caracteres e sem a chave', async () => {
  const f = fetchFalso(() => recusa(`Chave recebida ${CHAVE.replace('chave', 'sk')}${'x'.repeat(30)} e ${'y'.repeat(400)}`, 'invalid_request_error', 400));
  const r = await preVoo(CHAVE, [{ modelo: 'gpt-6-luna', esforco: 'low' }], { fetch: f, esperas: [] });
  assert.ok(r.recusadas[0].motivo.length <= 200);
  assert.ok(!r.recusadas[0].motivo.includes('1234567890'));
});

test('pré-voo: chave recusada (401) para tudo, sem mostrar a chave', async () => {
  const f = fetchFalso(() => ({ status: 401, json: { error: { message: `Incorrect API key provided: ${CHAVE}`, code: 'invalid_api_key' } } }));
  await assert.rejects(
    () => preVoo(CHAVE, [{ modelo: 'gpt-6-luna', esforco: 'low' }], { fetch: f, esperas: [] }),
    (e) => e.fatal === true && /401/.test(e.message) && !e.message.includes(CHAVE),
  );
});

test('pré-voo: 429 de cota esgotada para tudo (não é recusa do modelo)', async () => {
  const f = fetchFalso(() => ({ status: 429, json: { error: { message: 'You exceeded your current quota.', code: 'insufficient_quota' } } }));
  await assert.rejects(() => preVoo(CHAVE, [{ modelo: 'gpt-6-luna', esforco: 'low' }], { fetch: f, esperas: [1, 1] }), (e) => e.fatal === true && e.limiteDeUso === true);
  assert.equal(f.chamadas.length, 1);
});

test('pré-voo: falha passageira (rede, 429 de taxa, 5xx) tenta de novo e aceita quando passa', async () => {
  const f = fetchFalso((_, n) => (n === 1 ? new TypeError('fetch failed') : n === 2 ? { status: 503, json: {} } : ok));
  const r = await preVoo(CHAVE, [{ modelo: 'gpt-6-luna', esforco: 'low' }], { fetch: f, esperas: [1, 1] });
  assert.equal(r.aceitas.length, 1);
  assert.equal(f.chamadas.length, 3);
});

test('pré-voo: falha passageira que não passa deixa o pré-voo inconclusivo (lança, não tira da grade)', async () => {
  const f = fetchFalso(() => ({ status: 500, json: {} }));
  await assert.rejects(() => preVoo(CHAVE, [{ modelo: 'gpt-6-luna', esforco: 'low' }], { fetch: f, esperas: [1, 1] }), (e) => e.infra === true && /inconclusivo/i.test(e.message));
  assert.equal(f.chamadas.length, 3);
});

test('avisosDoPreVoo: uma linha por combinação recusada, com o motivo', () => {
  const avisos = avisosDoPreVoo({ aceitas: [], recusadas: [{ modelo: 'gpt-6-luna', esforco: 'high', motivo: '400 unsupported_value: x' }, { modelo: 'gpt-4.1', esforco: null, motivo: '404 model_not_found: y' }] });
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /gpt-6-luna\/high/);
  assert.match(avisos[0], /400 unsupported_value: x/);
  assert.match(avisos[1], /gpt-4\.1\/sem/);
  assert.deepEqual(avisosDoPreVoo({ aceitas: [{}], recusadas: [] }), []);
});
