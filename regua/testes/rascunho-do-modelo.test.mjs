// Desde 19/12 o painel esconde o modelo de formatação da conta cliente e só aceita modelo oferecido. A régua monta o agente como cliente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelosDaGrade } from '../src/chave.mjs';
import { patchDoModelo } from '../src/cliente-painel.mjs';

test('o rascunho nunca leva formatacao.modelo; em demonstração não mexe no modelo', () => {
  assert.deepEqual(patchDoModelo('demonstracao', { modelo: 'm', esforco: 'low' }, 'p'), {});
  assert.deepEqual(patchDoModelo('real', { modelo: 'm', esforco: null }, 'p'), { 'ia.provedorId': 'p', 'ia.modelo': 'm', 'ia.esforco': null });
});

test('todo modelo da grade é cadastrado como oferecido, e o de formatação continua marcado', () => {
  const ms = modelosDaGrade({ grades: { a: [{ modelo: 'm', esforco: 'low' }] }, formatacao: 'f' });
  assert.ok(ms.every((m) => m.oferecer === true));
  assert.deepEqual(ms.filter((m) => m.formatacao).map((m) => m.id), ['f']);
});
