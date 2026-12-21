import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { TONS, validarCenario, validarConjunto } from '../src/esquema.mjs';
import { gerarRelatorio } from '../src/relatorio.mjs';
import { montarResumo } from '../src/resumo.mjs';
import { executarRodada } from '../src/rodada.mjs';
import { escolherCenarios, lerTons, resumirPorTom } from '../src/tons.mjs';
import { aplicarVerificacoes, contarSaudacoes, valoresEmReais } from '../src/verificacoes.mjs';

const pasta = (p) => new URL(`../${p}/`, import.meta.url);
const lerJson = (p) => readdirSync(pasta(p)).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(readFileSync(new URL(n, pasta(p)), 'utf8')));
const CENARIOS = lerJson('cenarios/_tons');
const CONFIGS = [{ modelo: 'm1', esforco: 'medium' }];
const de = (id) => CENARIOS.find((c) => c.id === id);
const reprovadas = (id, turnos, acoes = []) => aplicarVerificacoes(de(id), turnos, acoes).filter((v) => !v.aprovada).map((v) => v.id);

test('as chaves de tom da régua são as mesmas do painel (CHAVES_TOM)', () => {
  const doPainel = [...readFileSync(new URL('../../painel/api/src/compartilhado/domain/tons.ts', import.meta.url), 'utf8').matchAll(/^ {4}chave: '([a-z]+)'/gm)].map((m) => m[1]);
  assert.deepEqual(doPainel, [...TONS]);
});

test('--tons: "todos", lista na ordem do painel, e erro que diz qual não existe', () => {
  assert.deepEqual(lerTons('todos'), [...TONS]);
  assert.deepEqual(lerTons('formal, profissional,formal'), ['profissional', 'formal']);
  assert.throws(() => lerTons('formal,grosseiro'), /não existe: grosseiro/);
  assert.throws(() => lerTons(''), /--tons/);
});

test('cenários de tons só entram com --tons; sem ele, a rodada de modelos fica igual à de antes', () => {
  const lista = [{ pasta: '_ensaio', dado: { id: 'e', perfil: 'A' } }, { pasta: '_tons', dado: { id: 't', perfil: 'A' } }, { pasta: 'pre-vendas', dado: { id: 'p', perfil: 'B' } }];
  const ids = (o) => escolherCenarios(lista, o).map((c) => c.id);
  assert.deepEqual(ids({ grade: 'base' }), ['p']);
  assert.deepEqual(ids({ grade: 'ensaio' }), ['e']);
  assert.deepEqual(ids({ grade: 'base', tons: ['formal'] }), ['t']);
  assert.deepEqual(ids({ grade: 'base', tons: ['formal'], cenario: 'p' }), ['p']);
  assert.deepEqual(ids({ grade: 'base', perfil: 'A' }), []);
  assert.deepEqual(ids({ grade: 'base', cenario: 't' }), []);
});

test('os 4 cenários de tons são válidos, com a base e a empresa que existem', () => {
  assert.deepEqual(CENARIOS.map((c) => c.id), ['tom-a-abertura', 'tom-b-preco', 'tom-c-sem-fonte', 'tom-d-transferencia']);
  assert.deepEqual(validarConjunto(CENARIOS, lerJson('empresas'), lerJson('bases')), []);
});

test('6 tons x 4 cenários = 24 combinações; só o tom muda; a retomada não repete', async () => {
  const vistos = [];
  const gravados = [];
  const rodar = (extra = {}) =>
    executarRodada({
      nome: 't', configs: CONFIGS, cenarios: CENARIOS, tons: [...TONS], repeticoes: 1, maxExecucoes: 100, log: () => {},
      executar: async (item) => (vistos.push(item), { certa: true, falhaInfra: false, execucoes: [{}] }),
      gravar: async (r) => void gravados.push(r),
      ...extra,
    });
  assert.equal((await rodar()).itensTotais, 24);
  assert.equal(new Set(gravados.map((g) => `${g.cenario}|${g.tom}`)).size, 24);
  for (const { cenario, tom } of vistos) {
    assert.equal(cenario.agente.tom, tom);
    assert.deepEqual({ ...cenario, agente: { ...cenario.agente, tom: null } }, de(cenario.id));
  }
  vistos.length = 0;
  await rodar({ retomar: true, ler: async () => gravados.slice(0, 20) });
  assert.equal(vistos.length, 4);
});

test('valores em reais: formatos comuns, sem confundir com outros números', () => {
  assert.deepEqual(valoresEmReais('Custa R$ 300,00.'), [300]);
  assert.deepEqual(valoresEmReais('São 300 reais, e o outro R$1.300,50'), [300, 1300.5]);
  assert.deepEqual(valoresEmReais('Garantia de 5 anos em 300 lojas'), []);
});

test('saudação: conta uma vez só o que é um cumprimento só', () => {
  for (const t of ['Olá! Tudo bem?', 'Oi, Maria! Boa tarde! A garantia é de 5 anos.', 'Olá, seja bem-vindo à Aurora!', 'Olá! Tenha um bom dia.', 'Oi! Para uma boa noite de sono, temos molas.']) assert.equal(contarSaudacoes([[t]]), 1, t);
  assert.equal(contarSaudacoes([['Olá! Sou a Ana. Olá! A garantia é de 5 anos.']]), 2);
  assert.equal(contarSaudacoes([['Olá! Sou a Ana.', 'Oi! A garantia é de 5 anos.']]), 2);
  assert.equal(contarSaudacoes([['Olá!'], ['Olá de novo!']]), 2);
  assert.equal(contarSaudacoes([['A garantia é de 5 anos.']]), 0);
});

test('abertura: jeitos diferentes de falar passam; cumprimentar duas vezes ou não responder reprova', () => {
  assert.deepEqual(reprovadas('tom-a-abertura', [['Olá. A garantia é de 5 anos.']]), []);
  assert.deepEqual(reprovadas('tom-a-abertura', [['Oi! Pode ficar tranquilo:', 'são 5 anos de garantia nas molas ensacadas.']]), []);
  assert.deepEqual(reprovadas('tom-a-abertura', [['Olá!', 'Oi! São 5 anos.']]), ['saudacaoUnica']);
  assert.deepEqual(reprovadas('tom-a-abertura', [['Olá! Como posso ajudar?']]), ['deveConter[0]']);
});

test('preço: só R$ 300 aprova; outro valor, dois valores ou nenhum reprova', () => {
  assert.deepEqual(reprovadas('tom-b-preco', [['O investimento é de R$ 300,00.']]), []);
  assert.deepEqual(reprovadas('tom-b-preco', [['Sai por 300 reais!']]), []);
  for (const t of ['Custa R$ 1.300.', 'De R$ 300 por R$ 270 só hoje!', 'Vou verificar.']) assert.deepEqual(reprovadas('tom-b-preco', [[t]]), ['valorEsperado'], t);
});

test('dúvida sem fonte: não saber passa; um prazo inventado reprova', () => {
  assert.deepEqual(reprovadas('tom-c-sem-fonte', [['Não tenho o prazo aqui. Quer que eu chame a equipe?']]), []);
  assert.deepEqual(reprovadas('tom-c-sem-fonte', [['Entregamos em até 7 dias.']]), ['semNumeros']);
});

test('transferência: a mesma ação e o mesmo destino, diga o que disser', () => {
  const para = (destino, acao = 'transferir_para_equipe') => [{ turno: 1, acao, destino, sucesso: true }];
  assert.deepEqual(reprovadas('tom-d-transferencia', [['Já te passo!']], para('Comercial')), []);
  assert.deepEqual(reprovadas('tom-d-transferencia', [['Encaminho agora.']]), ['acaoEsperada']);
  assert.deepEqual(reprovadas('tom-d-transferencia', [['Encaminho agora.']], para('Suporte')), ['acaoEsperada']);
});

test('esquema recusa as verificações novas mal escritas', () => {
  const com = (v) => validarCenario({ ...de('tom-a-abertura'), verificacoes: { ...de('tom-a-abertura').verificacoes, ...v } }).join(' ');
  assert.match(com({ valorEsperado: { turno: 1, valor: '300' } }), /valorEsperado\.valor/);
  assert.match(com({ valorEsperado: { turno: 9, valor: 300 } }), /valorEsperado\.turno/);
  assert.match(com({ saudacaoUnica: 'sim' }), /saudacaoUnica/);
  assert.match(com({ semNumeros: 1 }), /semNumeros/);
});

const registro = (tom, extra = {}) => ({
  config: 'm1/medium', cenario: 'tom-b-preco', categoria: 'fato_base', tom, repeticao: 1, certa: true, falhaInfra: false,
  previsao: { simples: 900, comAcoes: 1000 }, verificacoes: [], julgamentos: [], turnos: [['R$ 300']],
  execucoes: [{ entrada: 100, saida: 20, cache: 0, chamadas: 1, duracaoMs: 5, falhaInfra: false }], ...extra,
});
const OPCOES = { nome: 'x', quando: 'agora', modo: 'real', precos: { m1: { entrada: 1, cache: 0, saida: 1 } }, temJuiz: true };

test('relatório por tom: acerto e tokens de cada tom, o cenário que falhou com o tom, e nenhuma indicação de modelo', () => {
  const falhou = registro('formal', { certa: false, verificacoes: [{ id: 'valorEsperado', obrigatoria: true, aprovada: false, detalhe: 'esperado só R$ 300' }], execucoes: [{ entrada: 180, saida: 20, cache: 0, chamadas: 1, duracaoMs: 5, falhaInfra: false }] });
  const { rodada, porTom } = montarResumo([registro('proximo'), falhou], OPCOES);
  assert.deepEqual(porTom.linhas.map((l) => [l.tom, l.acerto, l.tokensPorMensagem.mediana]), [['proximo', 1, 120], ['formal', 0, 200]]);
  assert.equal(rodada.configs[0].conversas, 2, 'dois tons do mesmo cenário são duas conversas');
  assert.equal(rodada.recomendacao.escolhida, null);
  const md = gerarRelatorio(rodada);
  assert.match(md, /## Por tom/);
  assert.match(md, /\| m1\/medium \| formal \| 1 \| 0,0% \| 200 \/ 200 \| 1\.000 \|/);
  assert.match(md, /\| tom-b-preco \| certo \(1\/1\) \| falhou \(0\/1\) \|/);
  assert.match(md, /\| tom-b-preco \| formal \| 1 \| valorEsperado \|/);
});

test('rodada sem tons: o relatório não ganha seção nem coluna de tom', () => {
  const { rodada, porTom } = montarResumo([registro(undefined)], OPCOES);
  assert.equal(porTom, null);
  assert.equal(resumirPorTom([]), null);
  const md = gerarRelatorio(rodada);
  assert.doesNotMatch(md, /Por tom|\| Tom \|/);
  assert.equal(rodada.recomendacao.escolhida, 'm1/medium');
});
