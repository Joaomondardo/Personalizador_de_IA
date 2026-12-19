import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerJsonl, montarResumo, ultimosRegistros } from '../src/resumo.mjs';

const reg = (extra = {}) => ({
  config: 'demo/medium',
  cenario: 'c1',
  categoria: 'fato_empresa',
  repeticao: 1,
  certa: true,
  falhaInfra: false,
  previsao: { simples: 1000, comAcoes: 1500 },
  verificacoes: [],
  julgamentos: [],
  turnos: [['Oi!']],
  execucoes: [{ turno: 1, entrada: 100, saida: 20, cache: 0, chamadas: 1, duracaoMs: 50, falhaInfra: false }],
  ...extra,
});

test('lerJsonl ignora linha quebrada no fim', () => {
  const t = `${JSON.stringify({ a: 1 })}\n${JSON.stringify({ a: 2 })}\n{"a":`;
  assert.deepEqual(lerJsonl(t), [{ a: 1 }, { a: 2 }]);
});

test('fica a última linha de cada item', () => {
  const r = ultimosRegistros([reg({ falhaInfra: true, certa: false }), reg(), reg({ cenario: 'c2' })]);
  assert.equal(r.length, 2);
  assert.equal(r.find((x) => x.cenario === 'c1').falhaInfra, false);
});

test('resumo em demonstração avisa que o acerto não significa nada e que não há juiz nem preço', () => {
  const { rodada } = montarResumo([reg(), reg({ cenario: 'c2', certa: false, verificacoes: [{ id: 'deveConter[0]', obrigatoria: true, aprovada: false, detalhe: 'faltou' }] })], {
    nome: 'x',
    quando: 'agora',
    modo: 'demonstracao',
    precos: null,
    temJuiz: false,
  });
  assert.equal(rodada.configs.length, 1);
  assert.equal(rodada.configs[0].acerto, 0.5);
  assert.ok(rodada.avisos.some((a) => /demonstração/.test(a) && /não significa nada/.test(a)));
  assert.ok(rodada.avisos.some((a) => /Sem juiz/.test(a)));
  assert.ok(rodada.avisos.some((a) => /Sem preço/.test(a)));
  assert.equal(rodada.falhas.length, 1);
  assert.equal(rodada.falhas[0].trecho, 'Oi!');
  assert.equal(rodada.previsaoContraMedido[0].previstoSimples, 1000);
  assert.equal(rodada.previsaoContraMedido[0].medidoMediana, 120);
});

test('com preço do modelo, o custo por conversa certa aparece', () => {
  const { configs } = montarResumo([reg({ config: 'gpt-x/low', execucoes: [{ entrada: 1_000_000, saida: 0, cache: 0, chamadas: 1, duracaoMs: 1, falhaInfra: false }] })], {
    nome: 'x',
    quando: 'agora',
    modo: 'real',
    precos: { 'gpt-x': { entrada: 2, cache: 0.2, saida: 8 } },
    temJuiz: true,
  });
  assert.equal(configs[0].custoPorConversaCerta, 2);
});

test('em demonstração não há indicação de padrão, mesmo com acerto', () => {
  const { rodada } = montarResumo([reg()], { nome: 'x', quando: 'agora', modo: 'demonstracao', precos: null, temJuiz: false });
  assert.equal(rodada.recomendacao.escolhida, null);
  assert.match(rodada.recomendacao.motivo, /demonstração/);
});
