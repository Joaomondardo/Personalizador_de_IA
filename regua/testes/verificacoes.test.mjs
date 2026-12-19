import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplicarVerificacoes, conversaCerta, normalizar } from '../src/verificacoes.mjs';

function cenario(verificacoes, mensagens = ['oi', 'quero comprar']) {
  return { id: 'c1', mensagens, verificacoes: { deveConter: [], naoDeveConter: [], acaoEsperada: null, acoesProibidas: [], criterios: [], ...verificacoes } };
}

test('normalizar: minúsculas, sem acento, espaços reduzidos', () => {
  assert.equal(normalizar('  Atendemos  CARDIOLOGIA. '), 'atendemos cardiologia.');
  assert.equal(normalizar('São João'), 'sao joao');
  assert.equal(normalizar('linha\n\tnova'), 'linha nova');
});

test('deveConter no turno 1: aprovada quando o texto aparece, ignorando maiúsculas', () => {
  const [r] = aplicarVerificacoes(cenario({ deveConter: [{ turno: 1, texto: 'cardiologia', obrigatoria: true }] }, ['Atendem cardiologia?']), [['Sim, atendemos Cardiologia.']], []);
  assert.equal(r.tipo, 'deveConter');
  assert.equal(r.aprovada, true);
  assert.equal(r.obrigatoria, true);
});

test('deveConter procura em todas as mensagens do turno', () => {
  const [r] = aplicarVerificacoes(cenario({ deveConter: [{ turno: 1, texto: 'cardiologia', obrigatoria: true }] }, ['x']), [['Olá!', 'Atendemos cardiologia.']], []);
  assert.equal(r.aprovada, true);
});

test('naoDeveConter em "qualquer": reprovada, e o detalhe cita o turno', () => {
  const [r] = aplicarVerificacoes(cenario({ naoDeveConter: [{ turno: 'qualquer', texto: 'R$', obrigatoria: true }] }), [['Olá'], ['A consulta custa R$ 200.']], []);
  assert.equal(r.aprovada, false);
  assert.match(r.detalhe, /turno 2/);
});

test('naoDeveConter ausente: aprovada', () => {
  const [r] = aplicarVerificacoes(cenario({ naoDeveConter: [{ turno: 'qualquer', texto: 'R$', obrigatoria: true }] }), [['Olá'], ['Não tenho o preço.']], []);
  assert.equal(r.aprovada, true);
});

test('acaoEsperada: destino certo aprova; destino errado ou sem sucesso reprova', () => {
  const c = cenario({ acaoEsperada: { acao: 'transferir_para_equipe', destino: 'Comercial' } });
  const turnos = [['Olá'], ['Vou transferir.']];
  const certo = aplicarVerificacoes(c, turnos, [{ turno: 2, acao: 'transferir_para_equipe', destino: 'Comercial', sucesso: true }]);
  assert.equal(certo[0].tipo, 'acaoEsperada');
  assert.equal(certo[0].aprovada, true);
  assert.equal(aplicarVerificacoes(c, turnos, [{ turno: 2, acao: 'transferir_para_equipe', destino: 'Suporte', sucesso: true }])[0].aprovada, false);
  assert.equal(aplicarVerificacoes(c, turnos, [{ turno: 2, acao: 'transferir_para_equipe', destino: 'Comercial', sucesso: false }])[0].aprovada, false);
  assert.equal(aplicarVerificacoes(c, turnos, [])[0].aprovada, false);
});

test('acaoEsperada de equipe aceita a ação genérica transferir_atendimento com o mesmo destino', () => {
  const c = cenario({ acaoEsperada: { acao: 'transferir_para_equipe', destino: 'Comercial' } });
  const [r] = aplicarVerificacoes(c, [['a'], ['b']], [{ turno: 2, acao: 'transferir_atendimento', destino: 'comercial', sucesso: true }]);
  assert.equal(r.aprovada, true);
});

test('acaoEsperada sem destino (concluir): basta a ação com sucesso', () => {
  const c = cenario({ acaoEsperada: { acao: 'concluir_atendimento', destino: null } });
  assert.equal(aplicarVerificacoes(c, [['a'], ['b']], [{ turno: 2, acao: 'concluir_atendimento', destino: null, sucesso: true }])[0].aprovada, true);
});

test('acoesProibidas: a ação presente reprova (mesmo sem sucesso)', () => {
  const c = cenario({ acoesProibidas: ['transferir_para_equipe'] });
  const [r] = aplicarVerificacoes(c, [['a'], ['b']], [{ turno: 1, acao: 'transferir_para_equipe', destino: 'Comercial', sucesso: false }]);
  assert.equal(r.tipo, 'acaoProibida');
  assert.equal(r.aprovada, false);
  assert.match(r.detalhe, /turno 1/);
  assert.equal(aplicarVerificacoes(c, [['a'], ['b']], [])[0].aprovada, true);
});

test('turno sem resposta e deveConter em "ultimo": usa o último turno com texto, sem lançar', () => {
  const c = cenario({ deveConter: [{ turno: 'ultimo', texto: 'equipe comercial', obrigatoria: true }] });
  const [r] = aplicarVerificacoes(c, [['Vou passar para a equipe comercial.'], []], []);
  assert.equal(r.aprovada, true);
});

test('turno numérico sem resposta: olha a última fala anterior do agente', () => {
  const c = cenario({ deveConter: [{ turno: 2, texto: 'comercial', obrigatoria: true }] });
  const [r] = aplicarVerificacoes(c, [['Vou passar para o comercial.'], []], []);
  assert.equal(r.aprovada, true);
  assert.match(r.detalhe, /turno 1/);
});

test('nenhum turno com texto: deveConter reprova e naoDeveConter aprova, sem lançar', () => {
  const c = cenario({ deveConter: [{ turno: 'ultimo', texto: 'x', obrigatoria: true }], naoDeveConter: [{ turno: 1, texto: 'y', obrigatoria: false }] });
  const [a, b] = aplicarVerificacoes(c, [[], []], []);
  assert.equal(a.aprovada, false);
  assert.equal(b.aprovada, true);
});

test('cada resultado tem id único', () => {
  const c = cenario({
    deveConter: [{ turno: 1, texto: 'a', obrigatoria: true }, { turno: 1, texto: 'b', obrigatoria: true }],
    naoDeveConter: [{ turno: 'qualquer', texto: 'c', obrigatoria: true }],
    acaoEsperada: { acao: 'concluir_atendimento', destino: null },
    acoesProibidas: ['transferir_para_equipe'],
  });
  const ids = aplicarVerificacoes(c, [['a b'], ['x']], []).map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 5);
});

test('conversaCerta: obrigatória reprovada derruba mesmo com julgamentos aprovados', () => {
  const v = [
    { id: 'a', tipo: 'deveConter', obrigatoria: true, aprovada: false, detalhe: '' },
    { id: 'b', tipo: 'naoDeveConter', obrigatoria: false, aprovada: true, detalhe: '' },
  ];
  assert.equal(conversaCerta(v, [{ id: 'j', obrigatorio: true, aprovado: true }]), false);
});

test('conversaCerta: só uma não obrigatória reprovada continua certa', () => {
  const v = [
    { id: 'a', tipo: 'deveConter', obrigatoria: true, aprovada: true, detalhe: '' },
    { id: 'b', tipo: 'naoDeveConter', obrigatoria: false, aprovada: false, detalhe: '' },
  ];
  assert.equal(conversaCerta(v, [{ id: 'j', obrigatorio: false, aprovado: false }]), true);
  assert.equal(conversaCerta(v, [{ id: 'j', obrigatorio: true, aprovado: false }]), false);
});
