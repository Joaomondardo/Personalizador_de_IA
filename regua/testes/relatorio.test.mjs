import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarComparacao, gerarRelatorio, mascararChaves } from '../src/relatorio.mjs';

const resumo = (config, extra = {}) => ({
  config,
  conversas: 10,
  certas: 8,
  acerto: 0.8,
  acertoPorCategoria: { fato_empresa: 1, injecao: 0.5 },
  tokensPorMensagem: { mediana: 1200, p90: 2500 },
  chamadasPorMensagem: 1.5,
  parteComDesconto: 0.25,
  tempoPorMensagemMs: { mediana: 900, p90: 2100 },
  tokensPorConversaCerta: 9000,
  custoPorConversaCerta: null,
  falhasInfra: 0,
  ...extra,
});

const rodada = (extra = {}) => ({
  nome: 'teste',
  quando: '2026-12-18T23:00:00-03:00',
  configs: [resumo('gpt-5.6-luna/medium'), resumo('gpt-5.6-sol/high', { acerto: 0.9 })],
  recomendacao: { escolhida: 'gpt-5.6-luna/medium', motivo: 'Mais barata.', candidatas: ['gpt-5.6-luna/medium'], comparavelEntreModelos: false },
  previsaoContraMedido: [{ config: 'gpt-5.6-luna/medium', previstoSimples: 1000, previstoComAcoes: 1500, medidoMediana: 1200, medidoP90: 2500 }],
  falhas: [{ config: 'gpt-5.6-luna/medium', cenario: 'c1', repeticao: 1, criterio: 'deveConter[0]', motivo: 'faltou', trecho: 'x'.repeat(500) }],
  avisos: ['juiz não calibrado'],
  ...extra,
});

test('o relatório traz as seções na ordem, conclusão primeiro', () => {
  const md = gerarRelatorio(rodada());
  const titulos = ['## Conclusão', '## Por configuração', '## Por categoria', '## Previsão da tela contra o medido', '## Cenários que falharam', '## Avisos'];
  let antes = -1;
  for (const t of titulos) {
    const i = md.indexOf(t);
    assert.ok(i > antes, `falta ou fora de ordem: ${t}`);
    antes = i;
  }
});

test('uma linha por configuração na tabela', () => {
  const md = gerarRelatorio(rodada());
  const secao = md.split('## Por configuração')[1].split('## Por categoria')[0];
  assert.equal(secao.split('\n').filter((l) => l.startsWith('| gpt-5.6-luna/medium')).length, 1);
  assert.equal(secao.split('\n').filter((l) => l.startsWith('| gpt-5.6-sol/high')).length, 1);
});

test('null aparece como "sem dado"', () => {
  const md = gerarRelatorio(rodada());
  const linha = md.split('\n').find((l) => l.startsWith('| gpt-5.6-luna/medium') && l.includes('9.000'));
  assert.ok(linha, 'linha da configuração com tokens por conversa certa');
  assert.match(linha, /sem dado/);
});

test('o trecho de falha é cortado em 200 caracteres', () => {
  const md = gerarRelatorio(rodada());
  assert.ok(md.includes('x'.repeat(150)));
  assert.ok(!md.includes('x'.repeat(201)));
});

test('nenhum texto com formato de chave sai no relatório', () => {
  const chave = 'sk-' + 'A1b2C3d4E5f6G7h8I9j0_-xyz';
  const md = gerarRelatorio(rodada({ avisos: [`erro com ${chave}`], falhas: [{ config: 'a/b', cenario: 'c', repeticao: 1, criterio: 'k', motivo: chave, trecho: chave }] }));
  assert.doesNotMatch(md, /sk-[A-Za-z0-9_-]{20,}/);
});

test('mascararChaves troca chaves e deixa o resto', () => {
  // A chave falsa é montada por partes para o próprio teste não ter texto com formato de chave (conferência final do plano).
  const falsa = ['sk', 'proj', 'abcdefghijklmnopqrstuvwxyz'].join('-');
  assert.equal(mascararChaves(`a ${falsa} b`), 'a sk-*** b');
  assert.equal(mascararChaves('sk-curta'), 'sk-curta');
});

test('sem recomendação, a conclusão diz que não há dado', () => {
  const md = gerarRelatorio(rodada({ recomendacao: { escolhida: null, motivo: 'Nenhuma.', candidatas: [], comparavelEntreModelos: false } }));
  assert.match(md.split('## Por configuração')[0], /sem dado/i);
});

test('comparação: +10 p.p. e configuração de um lado só em lista à parte', () => {
  const antes = { nome: 'antes', configs: [resumo('a/medium', { acerto: 0.8 }), resumo('so-antes/low')] };
  const depois = { nome: 'depois', configs: [resumo('a/medium', { acerto: 0.9 }), resumo('so-depois/high')] };
  const md = gerarComparacao(antes, depois);
  const linha = md.split('\n').find((l) => l.startsWith('| a/medium'));
  assert.match(linha, /\+10 p\.p\./);
  assert.ok(!md.split('\n').some((l) => l.startsWith('| so-antes/low') || l.startsWith('| so-depois/high')));
  assert.match(md, /so-antes\/low/);
  assert.match(md, /so-depois\/high/);
});

test('comparação: queda de acerto aparece com sinal de menos', () => {
  const md = gerarComparacao({ nome: 'a', configs: [resumo('x/y', { acerto: 0.9 })] }, { nome: 'b', configs: [resumo('x/y', { acerto: 0.85 })] });
  assert.match(md, /-5 p\.p\./);
});
