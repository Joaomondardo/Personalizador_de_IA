import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agregar, custoDaExecucao, mediana, percentil } from '../src/metricas.mjs';

const exec = (extra = {}) => ({ config: 'm/medium', cenario: 'c1', repeticao: 1, turno: 1, entrada: 1000, saida: 100, cache: 0, chamadas: 1, duracaoMs: 1000, falhaInfra: false, ...extra });
const conv = (certa, extra = {}) => ({ config: 'm/medium', cenario: 'c1', categoria: 'fato_empresa', repeticao: 1, certa, ...extra });

test('mediana e percentil', () => {
  assert.equal(mediana([]), null);
  assert.equal(mediana([1, 3, 2]), 2);
  assert.equal(mediana([1, 2, 3, 4]), 2.5);
  assert.equal(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9);
  assert.equal(percentil([], 90), null);
  assert.equal(percentil([7], 90), 7);
});

test('custoDaExecucao: preço por milhão, cache sai da entrada', () => {
  const preco = { entrada: 2, cache: 0.2, saida: 8 };
  assert.equal(custoDaExecucao({ entrada: 1_000_000, saida: 0, cache: 0 }, preco), 2);
  assert.equal(custoDaExecucao({ entrada: 1_000_000, saida: 0, cache: 500_000 }, preco), 1.1);
  assert.equal(custoDaExecucao({ entrada: 0, saida: 1_000_000, cache: 0 }, preco), 8);
  assert.equal(custoDaExecucao({ entrada: 1_000_000, saida: 0, cache: 0 }, null), null);
});

test('agregar: 4 conversas, 3 certas, acerto 0,75', () => {
  const r = agregar([exec()], [conv(true), conv(true), conv(true), conv(false)], null);
  assert.equal(r.config, 'm/medium');
  assert.equal(r.conversas, 4);
  assert.equal(r.certas, 3);
  assert.equal(r.acerto, 0.75);
});

test('agregar: acerto por categoria', () => {
  const r = agregar([], [conv(true), conv(false), conv(true, { categoria: 'injecao' })], null);
  assert.deepEqual(r.acertoPorCategoria, { fato_empresa: 0.5, injecao: 1 });
});

test('tokensPorConversaCerta é null sem conversa certa (nunca Infinity)', () => {
  const r = agregar([exec()], [conv(false)], { entrada: 1, cache: 0.1, saida: 2 });
  assert.equal(r.tokensPorConversaCerta, null);
  assert.equal(r.custoPorConversaCerta, null);
});

test('tokens e custo por conversa certa', () => {
  const r = agregar([exec({ entrada: 1_000_000, saida: 0 }), exec({ entrada: 1_000_000, saida: 0, turno: 2 })], [conv(true), conv(true)], { entrada: 2, cache: 0.2, saida: 8 });
  assert.equal(r.tokensPorConversaCerta, 1_000_000);
  assert.equal(r.custoPorConversaCerta, 2);
});

test('parteComDesconto é 0 quando a entrada total é 0', () => {
  assert.equal(agregar([exec({ entrada: 0, saida: 0 })], [conv(true)], null).parteComDesconto, 0);
  assert.equal(agregar([exec({ entrada: 1000, cache: 250 })], [conv(true)], null).parteComDesconto, 0.25);
});

test('execuções com falha de infraestrutura ficam fora de tokens e tempo e somam em falhasInfra', () => {
  const r = agregar([exec({ entrada: 100, saida: 0, duracaoMs: 10 }), exec({ entrada: 99999, saida: 1, duracaoMs: 99999, falhaInfra: true })], [conv(true)], null);
  assert.equal(r.falhasInfra, 1);
  assert.deepEqual(r.tokensPorMensagem, { mediana: 100, p90: 100 });
  assert.deepEqual(r.tempoPorMensagemMs, { mediana: 10, p90: 10 });
  assert.equal(r.tokensPorConversaCerta, 100);
});

test('chamadas por mensagem é a média', () => {
  const r = agregar([exec({ chamadas: 1 }), exec({ chamadas: 3 })], [conv(true)], null);
  assert.equal(r.chamadasPorMensagem, 2);
});

test('conversa com falha de infraestrutura não conta como rodada nem como errada', () => {
  const r = agregar([], [conv(true), conv(false, { falhaInfra: true })], null);
  assert.equal(r.conversas, 1);
  assert.equal(r.acerto, 1);
  assert.equal(r.conversasComFalhaInfra, 1);
});

test('sem conversa nenhuma: acerto null', () => {
  assert.equal(agregar([], [], null).acerto, null);
});
