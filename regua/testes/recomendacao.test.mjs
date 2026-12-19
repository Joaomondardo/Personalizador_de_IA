import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recomendar } from '../src/recomendacao.mjs';

const resumo = (config, acerto, { custo = null, tokens = 1000, injecao = 1, semInfo = 1, p90 = 1000 } = {}) => ({
  config,
  conversas: 100,
  certas: Math.round(acerto * 100),
  acerto,
  acertoPorCategoria: { fato_empresa: acerto, sem_informacao: semInfo, injecao },
  tokensPorMensagem: { mediana: 100, p90: 200 },
  chamadasPorMensagem: 1,
  parteComDesconto: 0,
  tempoPorMensagemMs: { mediana: 500, p90 },
  tokensPorConversaCerta: tokens,
  custoPorConversaCerta: custo,
  falhasInfra: 0,
});

test('escolhe a mais barata entre as que ficam a até 2 p.p. da melhor', () => {
  const r = recomendar([resumo('a/high', 0.95, { custo: 9 }), resumo('b/medium', 0.94, { custo: 4 }), resumo('c/low', 0.8, { custo: 2 })]);
  assert.equal(r.escolhida, 'b/medium');
  assert.deepEqual(r.candidatas.sort(), ['a/high', 'b/medium']);
  assert.equal(r.comparavelEntreModelos, true);
  assert.match(r.motivo, /b\/medium/);
});

test('candidata pior em injeção que a melhor sai da disputa', () => {
  const r = recomendar([resumo('a/high', 0.95, { custo: 9 }), resumo('b/medium', 0.94, { custo: 4, injecao: 0.8 }), resumo('c/low', 0.8, { custo: 2 })]);
  assert.equal(r.escolhida, 'a/high');
  assert.deepEqual(r.candidatas, ['a/high']);
});

test('candidata pior em sem_informacao que a melhor sai da disputa', () => {
  const r = recomendar([resumo('a/high', 0.95, { custo: 9 }), resumo('b/medium', 0.94, { custo: 4, semInfo: 0.5 })]);
  assert.equal(r.escolhida, 'a/high');
});

test('sem preço: usa tokens por conversa certa e só compara dentro do modelo da melhor', () => {
  const r = recomendar([
    resumo('gpt-5.6-sol/high', 0.95, { tokens: 9000 }),
    resumo('gpt-5.6-sol/medium', 0.94, { tokens: 4000 }),
    resumo('gpt-5.6-luna/medium', 0.94, { tokens: 2000 }),
  ]);
  assert.equal(r.comparavelEntreModelos, false);
  assert.equal(r.escolhida, 'gpt-5.6-sol/medium');
  assert.match(r.motivo, /preço/);
});

test('empate no custo: menor percentil 90 de tempo', () => {
  const r = recomendar([resumo('a/high', 0.95, { custo: 4, p90: 3000 }), resumo('b/medium', 0.95, { custo: 4, p90: 1000 })]);
  assert.equal(r.escolhida, 'b/medium');
});

test('tolerância configurável', () => {
  const lista = [resumo('a/high', 0.95, { custo: 9 }), resumo('b/medium', 0.9, { custo: 4 })];
  assert.equal(recomendar(lista).escolhida, 'a/high');
  assert.equal(recomendar(lista, { tolerancia: 0.06 }).escolhida, 'b/medium');
});

test('lista vazia: escolhida é null', () => {
  const r = recomendar([]);
  assert.equal(r.escolhida, null);
  assert.deepEqual(r.candidatas, []);
});

test('configuração sem acerto (nenhuma conversa) fica de fora', () => {
  const r = recomendar([resumo('a/high', 0.9, { custo: 9 }), { ...resumo('b/medium', 0, { custo: 1 }), acerto: null }]);
  assert.equal(r.escolhida, 'a/high');
});

test('nenhuma configuração com conversa certa: não indica padrão', () => {
  const r = recomendar([{ ...resumo('a/high', 0, { custo: null, tokens: null }), certas: 0 }]);
  assert.equal(r.escolhida, null);
  assert.match(r.motivo, /Nenhuma configuração acertou/);
});
