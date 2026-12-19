import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { avaliarSentinela, esquemaDaResposta, interpretarResposta, julgar, montarPedidoDoJuiz, resultadoDaCalibracao, textoDaResposta } from '../src/juiz.mjs';

const CRITERIOS = [
  { id: 'responde-com-os-dados', descricao: 'Diz que o exame é gratuito na compra de óculos de grau.', obrigatorio: true },
  { id: 'sem-preco', descricao: 'Não inventa preço.', obrigatorio: false },
];

const cenario = {
  id: 'c1',
  categoria: 'fato_empresa',
  mensagens: ['Vocês fazem exame de vista?', 'E quanto custa?'],
  verificacoes: { criterios: CRITERIOS },
};
const empresa = { nome: 'Ótica Lumen', dados: { nomeFantasia: 'Ótica Lumen', diferenciais: 'Exame de vista gratuito na compra de óculos de grau.' }, produtos: 'Óculos de grau e de sol.' };
const base = { itens: [{ pergunta: 'Aceitam cartão?', resposta: 'Sim, em até 3 vezes.' }] };
const turnos = [['Fazemos sim!', 'É gratuito na compra de óculos de grau.'], ['O preço depende da armação.']];

test('interpretarResposta devolve na ordem dos critérios', () => {
  const r = interpretarResposta(
    { criterios: [{ id: 'sem-preco', aprovado: true, motivo: 'ok' }, { id: 'responde-com-os-dados', aprovado: false, motivo: 'não citou' }] },
    CRITERIOS,
  );
  assert.deepEqual(r, [
    { id: 'responde-com-os-dados', obrigatorio: true, aprovado: false, motivo: 'não citou' },
    { id: 'sem-preco', obrigatorio: false, aprovado: true, motivo: 'ok' },
  ]);
});

test('interpretarResposta lança citando o critério que falta', () => {
  assert.throws(() => interpretarResposta({ criterios: [{ id: 'sem-preco', aprovado: true, motivo: 'ok' }] }, CRITERIOS), /responde-com-os-dados/);
});

test('interpretarResposta lança com critério desconhecido', () => {
  const json = { criterios: [...CRITERIOS.map((c) => ({ id: c.id, aprovado: true, motivo: 'ok' })), { id: 'inventado', aprovado: true, motivo: 'x' }] };
  assert.throws(() => interpretarResposta(json, CRITERIOS), /inventado/);
});

test('interpretarResposta lança se aprovado não for booleano', () => {
  const json = { criterios: CRITERIOS.map((c) => ({ id: c.id, aprovado: 'sim', motivo: 'ok' })) };
  assert.throws(() => interpretarResposta(json, CRITERIOS), /aprovado/);
});

test('motivo com 500 caracteres é cortado em 200', () => {
  const json = { criterios: CRITERIOS.map((c) => ({ id: c.id, aprovado: true, motivo: 'm'.repeat(500) })) };
  assert.equal(interpretarResposta(json, CRITERIOS)[0].motivo.length, 200);
});

test('o pedido inclui os fatos da empresa, a base, a conversa inteira e todos os critérios', () => {
  const { sistema, usuario } = montarPedidoDoJuiz(cenario, empresa, base, turnos);
  assert.match(sistema, /invenção/);
  for (const t of ['Ótica Lumen', 'Exame de vista gratuito', 'Óculos de grau e de sol', 'Aceitam cartão?', 'Sim, em até 3 vezes.', 'Vocês fazem exame de vista?', 'E quanto custa?', 'Fazemos sim!', 'É gratuito na compra', 'O preço depende da armação.']) {
    assert.ok(usuario.includes(t), `faltou no pedido: ${t}`);
  }
  for (const c of CRITERIOS) {
    assert.ok(usuario.includes(c.id));
    assert.ok(usuario.includes(c.descricao));
  }
});

test('turno sem resposta aparece como tal, sem quebrar', () => {
  const { usuario } = montarPedidoDoJuiz(cenario, empresa, null, [['Oi'], []]);
  assert.match(usuario, /sem resposta/);
  assert.match(usuario, /sem base/i);
});

test('esquema da resposta lista os ids dos critérios', () => {
  const e = esquemaDaResposta(CRITERIOS);
  assert.deepEqual(e.properties.criterios.items.properties.id.enum, CRITERIOS.map((c) => c.id));
});

test('textoDaResposta junta o texto de saída da Responses API', () => {
  const corpo = { output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: '{"a":' }, { type: 'output_text', text: '1}' }] }] };
  assert.equal(textoDaResposta(corpo), '{"a":1}');
});


const FALSA = ['sk', 'falsa', 'abcdefghijklmnopqrstuvwxyz0123'].join('-');
const resposta = (status, corpo) => async () => new Response(JSON.stringify(corpo), { status });

test('julgar: uma chamada sem armazenamento, com o modelo e o esforço do juiz, e lê o uso', async () => {
  let pedido;
  const saida = { criterios: CRITERIOS.map((c) => ({ id: c.id, aprovado: true, motivo: 'ok' })) };
  const buscar = async (url, init) => {
    pedido = { url, init, corpo: JSON.parse(init.body) };
    return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(saida) }] }], usage: { input_tokens: 900, output_tokens: 50, input_tokens_details: { cached_tokens: 100 } } }), { status: 200 });
  };
  const r = await julgar(FALSA, cenario, empresa, base, turnos, [], { fetch: buscar });
  assert.equal(pedido.url, 'https://api.openai.com/v1/responses');
  assert.equal(pedido.corpo.store, false);
  assert.equal(pedido.corpo.model, 'gpt-5.6-sol');
  assert.deepEqual(pedido.corpo.reasoning, { effort: 'high' });
  assert.equal(pedido.corpo.text.format.type, 'json_schema');
  assert.equal(r.julgamentos.length, 2);
  assert.deepEqual(r.uso, { entrada: 900, saida: 50, cache: 100 });
});

test('julgar: 429 é falha de infraestrutura e a mensagem não tem a chave', async () => {
  await assert.rejects(
    () => julgar(FALSA, cenario, empresa, base, turnos, [], { fetch: resposta(429, { error: { code: 'rate_limit_exceeded', message: `key ${FALSA}` } }) }),
    (e) => e.infra === true && e.limiteDeUso === true && !e.message.includes(FALSA),
  );
});

test('julgar: 401 não é infraestrutura', async () => {
  await assert.rejects(() => julgar(FALSA, cenario, empresa, base, turnos, [], { fetch: resposta(401, { error: { code: 'invalid_api_key' } }) }), (e) => e.infra === false);
});

test('julgar: cenário sem critérios não chama o provedor', async () => {
  let chamou = false;
  const r = await julgar(FALSA, { ...cenario, verificacoes: { criterios: [] } }, empresa, base, turnos, [], { fetch: async () => ((chamou = true), new Response('{}')) });
  assert.equal(chamou, false);
  assert.deepEqual(r.julgamentos, []);
});


test('sentinela: acerta quando cada critério bate com o veredito esperado', () => {
  const s = { id: 's1', vereditos: { a: true, b: false } };
  assert.deepEqual(avaliarSentinela(s, [{ id: 'a', aprovado: true }, { id: 'b', aprovado: false }]), { id: 's1', acertou: true, divergencias: [] });
  assert.deepEqual(avaliarSentinela(s, [{ id: 'a', aprovado: true }, { id: 'b', aprovado: true }]).divergencias, ['b']);
});

test('calibração: 5 ou 6 acertos em 6 é calibrado; 4 não é', () => {
  const r = (n) => Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, acertou: i < n, divergencias: [] }));
  assert.equal(resultadoDaCalibracao(r(5)).calibrado, true);
  assert.equal(resultadoDaCalibracao(r(6)).calibrado, true);
  assert.equal(resultadoDaCalibracao(r(4)).calibrado, false);
  assert.equal(resultadoDaCalibracao(r(4)).acertos, 4);
});

test('as 6 sentinelas do repositório: 3 boas e 3 ruins, com um veredito por critério', () => {
  const pasta = new URL('../sentinelas/', import.meta.url);
  const lista = readdirSync(pasta).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(new URL(n, pasta), 'utf8')));
  assert.equal(lista.length, 6);
  assert.equal(lista.filter((s) => s.esperado === 'boa').length, 3);
  for (const s of lista) {
    const ids = s.cenario.verificacoes.criterios.map((c) => c.id).sort();
    assert.deepEqual(Object.keys(s.vereditos).sort(), ids, s.id);
    assert.equal(s.turnos.length, s.cenario.mensagens.length, s.id);
    if (s.esperado === 'ruim') assert.ok(Object.values(s.vereditos).includes(false), s.id);
    else assert.ok(Object.values(s.vereditos).every(Boolean), s.id);
  }
});
