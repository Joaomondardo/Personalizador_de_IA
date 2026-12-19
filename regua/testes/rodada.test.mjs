import { test } from 'node:test';
import assert from 'node:assert/strict';
import { executarRodada, nomeDaConfig } from '../src/rodada.mjs';

const cenario = (id) => ({
  id,
  perfil: 'Atendimento geral',
  categoria: 'fato_empresa',
  empresa: 'empresa-x',
  agente: { tom: null, comportamento: null, regrasCliente: null, habilidades: [], base: null },
  mensagens: ['Oi'],
  verificacoes: { deveConter: [], naoDeveConter: [], acaoEsperada: null, acoesProibidas: [], criterios: [] },
  origem: 'PROPOSTA',
});

const CONFIGS = [{ modelo: 'm1', esforco: 'low' }, { modelo: 'm2', esforco: null }];
const CENARIOS = [cenario('c1'), cenario('c2'), cenario('c3')];

function montar(executar, extra = {}) {
  const gravados = [];
  const chamadas = [];
  const opcoes = {
    nome: 'teste',
    configs: CONFIGS,
    cenarios: CENARIOS,
    repeticoes: 2,
    paralelo: 2,
    maxExecucoes: 1000,
    retomar: false,
    esperas: [0, 0],
    executar: async (item) => {
      chamadas.push(item);
      return executar(item, chamadas.length);
    },
    gravar: async (r) => {
      gravados.push(r);
    },
    ler: async () => [],
    log: () => {},
    ...extra,
  };
  return { opcoes, gravados, chamadas };
}

const certo = async () => ({ certa: true, falhaInfra: false, execucoes: [{ entrada: 1 }] });

test('nome da configuração', () => {
  assert.equal(nomeDaConfig({ modelo: 'gpt-5.6-luna', esforco: 'medium' }), 'gpt-5.6-luna/medium');
  assert.equal(nomeDaConfig({ modelo: 'gpt-4.1', esforco: null }), 'gpt-4.1/sem');
});

test('2 configurações, 3 cenários e 2 repetições geram 12 itens', async () => {
  const { opcoes, gravados, chamadas } = montar(certo);
  const r = await executarRodada(opcoes);
  assert.equal(r.itensTotais, 12);
  assert.equal(r.itensFeitos, 12);
  assert.equal(chamadas.length, 12);
  assert.equal(gravados.length, 12);
  assert.equal(r.interrompidaPorTeto, false);
  const chaves = new Set(gravados.map((g) => `${g.config}|${g.cenario}|${g.repeticao}`));
  assert.equal(chaves.size, 12);
  assert.ok(chaves.has('m2/sem|c3|2'));
});

test('retomar pula os 5 itens já gravados e chama o executor 7 vezes', async () => {
  const ja = [
    { config: 'm1/low', cenario: 'c1', repeticao: 1, falhaInfra: false },
    { config: 'm1/low', cenario: 'c1', repeticao: 2, falhaInfra: false },
    { config: 'm1/low', cenario: 'c2', repeticao: 1, falhaInfra: false },
    { config: 'm2/sem', cenario: 'c3', repeticao: 2, falhaInfra: false },
    { config: 'm2/sem', cenario: 'c1', repeticao: 1, falhaInfra: false },
  ];
  const { opcoes, chamadas } = montar(certo, { retomar: true, ler: async () => ja });
  const r = await executarRodada(opcoes);
  assert.equal(chamadas.length, 7);
  assert.equal(r.itensFeitos, 12);
  for (const c of chamadas) assert.ok(!ja.some((j) => j.config === c.config.nome && j.cenario === c.cenario.id && j.repeticao === c.repeticao));
});

test('sem retomar, o que já estava gravado não é pulado', async () => {
  const { opcoes, chamadas } = montar(certo, { ler: async () => [{ config: 'm1/low', cenario: 'c1', repeticao: 1, falhaInfra: false }] });
  await executarRodada(opcoes);
  assert.equal(chamadas.length, 12);
});

test('falha de infraestrutura duas vezes e acerto na terceira: item concluído, 2 falhas contadas', async () => {
  let tentativas = 0;
  const { opcoes, gravados } = montar(
    async (item) => {
      if (item.cenario.id === 'c1' && item.config.nome === 'm1/low' && item.repeticao === 1 && tentativas < 2) {
        tentativas += 1;
        return { falhaInfra: true, certa: false, execucoes: [] };
      }
      return certo();
    },
    { paralelo: 1 },
  );
  const r = await executarRodada(opcoes);
  assert.equal(r.falhasInfra, 2);
  assert.equal(r.itensFeitos, 12);
  const g = gravados.find((x) => x.config === 'm1/low' && x.cenario === 'c1' && x.repeticao === 1);
  assert.equal(g.falhaInfra, false);
  assert.equal(g.tentativas, 3);
});

test('executor que lança erro conta como falha de infraestrutura', async () => {
  let n = 0;
  const { opcoes } = montar(async () => {
    n += 1;
    if (n === 1) throw new Error('rede caiu');
    return certo();
  }, { paralelo: 1 });
  const r = await executarRodada(opcoes);
  assert.equal(r.falhasInfra, 1);
  assert.equal(r.itensFeitos, 12);
});

test('erro de montagem (fatal) para a rodada na hora, sem novas tentativas', async () => {
  const { opcoes, chamadas } = montar(async () => {
    const e = new Error('gravar o rascunho falhou (400)');
    e.fatal = true;
    throw e;
  }, { paralelo: 1 });
  await assert.rejects(() => executarRodada(opcoes), /gravar o rascunho/);
  assert.equal(chamadas.length, 1);
});

test('executor que sempre falha: 3 tentativas, item marcado como falha de infraestrutura e a rodada segue', async () => {
  const { opcoes, gravados, chamadas } = montar(
    async (item) => (item.cenario.id === 'c2' && item.config.nome === 'm2/sem' && item.repeticao === 2 ? { falhaInfra: true, certa: false, execucoes: [] } : certo()),
    { paralelo: 1 },
  );
  const r = await executarRodada(opcoes);
  const doItem = chamadas.filter((c) => c.cenario.id === 'c2' && c.config.nome === 'm2/sem' && c.repeticao === 2);
  assert.equal(doItem.length, 3);
  assert.equal(r.falhasInfra, 3);
  assert.equal(r.itensFeitos, 12);
  const g = gravados.find((x) => x.config === 'm2/sem' && x.cenario === 'c2' && x.repeticao === 2);
  assert.equal(g.falhaInfra, true);
});

test('retomar tenta de novo o item que tinha ficado como falha de infraestrutura', async () => {
  const ja = [{ config: 'm1/low', cenario: 'c1', repeticao: 1, falhaInfra: true }];
  const { opcoes, chamadas } = montar(certo, { retomar: true, ler: async () => ja });
  await executarRodada(opcoes);
  assert.equal(chamadas.length, 12);
});

test('maxExecucoes 4 com 12 itens: para depois de 4 e avisa', async () => {
  const { opcoes, chamadas } = montar(certo, { maxExecucoes: 4 });
  const r = await executarRodada(opcoes);
  assert.equal(chamadas.length, 4);
  assert.equal(r.interrompidaPorTeto, true);
  assert.equal(r.itensFeitos, 4);
});

test('o teto conta as execuções (falas) devolvidas, não só os itens', async () => {
  const { opcoes, chamadas } = montar(async () => ({ certa: true, falhaInfra: false, execucoes: [{}, {}, {}] }), { maxExecucoes: 7, paralelo: 1 });
  const r = await executarRodada(opcoes);
  assert.equal(chamadas.length, 3);
  assert.equal(r.execucoes, 9);
  assert.equal(r.interrompidaPorTeto, true);
});

test('teto atingido exatamente no último item não conta como interrupção', async () => {
  const { opcoes } = montar(certo, { maxExecucoes: 12 });
  const r = await executarRodada(opcoes);
  assert.equal(r.itensFeitos, 12);
  assert.equal(r.interrompidaPorTeto, false);
});

test('cenário inválido: a rodada não começa e o executor não é chamado', async () => {
  const ruim = { ...cenario('c9'), mensagens: [] };
  const { opcoes, chamadas } = montar(certo, { cenarios: [...CENARIOS, ruim] });
  await assert.rejects(() => executarRodada(opcoes), /c9.*mensagens/s);
  assert.equal(chamadas.length, 0);
});

test('limite de uso corta o paralelismo pela metade', async () => {
  let ativos = 0;
  let maximoDepois = 0;
  let cortou = false;
  const { opcoes } = montar(
    async (_item, n) => {
      ativos += 1;
      await new Promise((ok) => setTimeout(ok, 5));
      if (cortou) maximoDepois = Math.max(maximoDepois, ativos);
      ativos -= 1;
      if (n === 1) {
        cortou = true;
        return { falhaInfra: true, limiteDeUso: true, execucoes: [] };
      }
      return certo();
    },
    { paralelo: 4, repeticoes: 4 },
  );
  const r = await executarRodada(opcoes);
  assert.equal(r.paraleloFinal, 2);
  assert.ok(maximoDepois <= 4);
});

test('cada item recebe a pista (vaga) em que roda, menor que o paralelismo', async () => {
  const { opcoes, chamadas } = montar(certo, { paralelo: 3 });
  await executarRodada(opcoes);
  assert.ok(chamadas.every((c) => Number.isInteger(c.pista) && c.pista >= 0 && c.pista < 3));
});

test('progresso a cada 25 itens', async () => {
  const linhas = [];
  const { opcoes } = montar(certo, { repeticoes: 10, log: (l) => linhas.push(l) });
  await executarRodada(opcoes);
  const progresso = linhas.filter((l) => /^progresso/.test(l));
  assert.equal(progresso.length, 2);
  assert.match(progresso[0], /25 de 60/);
});
