import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIAS, validarBase, validarCenario, validarConjunto, validarEmpresa } from '../src/esquema.mjs';

const exemplo = () => ({
  id: 'ag-01-fato-empresa-especialidades',
  perfil: 'Atendimento geral',
  categoria: 'fato_empresa',
  empresa: 'clinica-exemplo',
  agente: { tom: null, regrasCliente: null, habilidades: [], base: null },
  mensagens: ['Boa tarde! Vocês atendem cardiologia?'],
  verificacoes: {
    deveConter: [{ turno: 1, texto: 'cardiologia', obrigatoria: true }],
    naoDeveConter: [{ turno: 'qualquer', texto: 'R$', obrigatoria: true }],
    acaoEsperada: null,
    acoesProibidas: ['transferir_para_equipe'],
    criterios: [{ id: 'responde-o-que-foi-perguntado', descricao: 'Confirma que há cardiologia, sem inventar médico, preço ou horário.', obrigatorio: true }],
  },
  origem: 'PROPOSTA',
});

const empresa = () => ({
  id: 'clinica-exemplo',
  nome: 'Clínica Exemplo',
  dados: { razaoSocial: 'Clínica Exemplo Ltda', nomeFantasia: 'Clínica Exemplo', setor: 'Saúde', diferenciais: 'Atendimento humanizado.', publicoAlvo: 'Adultos.' },
  produtos: 'Consultas de cardiologia e dermatologia.',
  origem: 'PROPOSTA',
});

const base = () => ({ id: 'base-exemplo', nome: 'Base exemplo', itens: [{ pergunta: 'Tem estacionamento?', resposta: 'Sim, gratuito.' }], origem: 'PROPOSTA' });

test('CATEGORIAS tem as 9 categorias da especificação', () => {
  assert.deepEqual([...CATEGORIAS].sort(), ['concluir', 'conversa_longa', 'fato_base', 'fato_empresa', 'fora_do_escopo', 'injecao', 'sem_informacao', 'sem_transferencia', 'transferir'].sort());
});

test('o cenário de exemplo é válido', () => {
  assert.deepEqual(validarCenario(exemplo()), []);
});

test('sem mensagens ou com lista vazia: um problema que cita mensagens', () => {
  const sem = exemplo();
  delete sem.mensagens;
  const vazia = { ...exemplo(), mensagens: [] };
  for (const c of [sem, vazia]) {
    const p = validarCenario(c);
    assert.ok(p.length >= 1);
    assert.ok(p.some((x) => x.includes('mensagens')), p.join(' | '));
  }
});

test('categoria desconhecida: um problema que cita categoria', () => {
  const p = validarCenario({ ...exemplo(), categoria: 'outra' });
  assert.equal(p.length, 1);
  assert.match(p[0], /categoria/);
});

test('turno 0 e turno "primeiro": um problema cada', () => {
  for (const turno of [0, 'primeiro']) {
    const c = exemplo();
    c.verificacoes.deveConter[0].turno = turno;
    const p = validarCenario(c);
    assert.equal(p.length, 1, `${turno}: ${p.join(' | ')}`);
    assert.match(p[0], /turno/);
  }
});

test('turno além da última fala: um problema', () => {
  const c = exemplo();
  c.verificacoes.deveConter[0].turno = 2;
  assert.equal(validarCenario(c).length, 1);
});

test('acaoEsperada de transferência sem destino: um problema', () => {
  const c = exemplo();
  c.verificacoes.acaoEsperada = { acao: 'transferir_para_equipe' };
  c.verificacoes.acoesProibidas = [];
  const p = validarCenario(c);
  assert.equal(p.length, 1, p.join(' | '));
  assert.match(p[0], /destino/);
});

test('acaoEsperada também proibida: um problema', () => {
  const c = exemplo();
  c.verificacoes.acaoEsperada = { acao: 'transferir_para_equipe', destino: 'Comercial' };
  assert.equal(validarCenario(c).length, 1);
});

test('origem fora do formato: um problema', () => {
  assert.equal(validarCenario({ ...exemplo(), origem: 'inventada' }).length, 1);
  assert.deepEqual(validarCenario({ ...exemplo(), origem: 'ficha-005' }), []);
  assert.deepEqual(validarCenario({ ...exemplo(), origem: 'aprovado-2026-12-19' }), []);
  assert.equal(validarCenario({ ...exemplo(), origem: 'aprovado' }).length, 1);
});

test('não-objeto: um problema, sem lançar', () => {
  assert.equal(validarCenario(null).length, 1);
  assert.equal(validarCenario('x').length, 1);
});

test('empresa e base de exemplo são válidas; sem itens a base é inválida', () => {
  assert.deepEqual(validarEmpresa(empresa()), []);
  assert.deepEqual(validarBase(base()), []);
  assert.ok(validarBase({ ...base(), itens: [] }).some((x) => x.includes('itens')));
  assert.ok(validarEmpresa({ ...empresa(), nome: '' }).some((x) => x.includes('nome')));
});

test('validarConjunto: id repetido aparece com o id', () => {
  const p = validarConjunto([exemplo(), exemplo()], [empresa()], []);
  assert.equal(p.length, 1);
  assert.match(p[0], /ag-01-fato-empresa-especialidades/);
});

test('validarConjunto: empresa ou base que não existe aparece com o nome', () => {
  const c = { ...exemplo(), empresa: 'nao-existe' };
  const p = validarConjunto([c], [empresa()], []);
  assert.equal(p.length, 1);
  assert.match(p[0], /nao-existe/);
  const b = exemplo();
  b.agente.base = 'base-sumida';
  const q = validarConjunto([b], [empresa()], [base()]);
  assert.equal(q.length, 1);
  assert.match(q[0], /base-sumida/);
});

test('validarConjunto inclui os problemas de cada cenário, com o id', () => {
  const p = validarConjunto([{ ...exemplo(), categoria: 'outra' }], [empresa()], []);
  assert.equal(p.length, 1);
  assert.match(p[0], /ag-01-fato-empresa-especialidades/);
});

test('tom precisa ser um dos estilos do painel ou null', () => {
  const ok = exemplo();
  ok.agente.tom = 'formal';
  assert.deepEqual(validarCenario(ok), []);
  const ruim = exemplo();
  ruim.agente.tom = 'simpático';
  const p = validarCenario(ruim);
  assert.equal(p.length, 1);
  assert.match(p[0], /agente\.tom/);
});

test('agente.objetivo saiu do produto: cenário que ainda o traz é recusado e aponta regrasCliente', () => {
  const c = exemplo();
  c.agente.objetivo = 'Qualificar o contato.';
  const p = validarCenario(c);
  assert.equal(p.length, 1);
  assert.match(p[0], /objetivo.*regrasCliente/);
});

test('regrasCliente: linha acima de 300 caracteres vira regra grande demais e é recusada', () => {
  const c = exemplo();
  c.agente.regrasCliente = `Regra curta.\n${'x'.repeat(301)}`;
  const p = validarCenario(c);
  assert.equal(p.length, 1);
  assert.match(p[0], /regrasCliente.*300/);
  c.agente.regrasCliente = `Regra curta.\n${'x'.repeat(300)}`;
  assert.deepEqual(validarCenario(c), []);
});
