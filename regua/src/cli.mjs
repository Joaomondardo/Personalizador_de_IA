#!/usr/bin/env node
// Linha de comando da régua.
//   npm run regua -- --rodada <nome> --grade <chave> --repeticoes 5 --paralelo 6 --max-execucoes 2000 [--modo demonstracao|real] [--retomar] [--perfil "<nome>"] [--cenario <id>] [--tons todos|<lista>]
//   npm run regua -- --comparar <rodada de antes> <rodada de depois>
//   npm run regua -- --calibrar-juiz
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { exigirAmbienteDaRegua, lerEnvDaRegua, RAIZ } from './ambiente.mjs';
import { validarConjunto } from './esquema.mjs';
import { executarRodada } from './rodada.mjs';
import { lerJsonl, montarResumo } from './resumo.mjs';
import { escolherCenarios, lerTons } from './tons.mjs';
import { gerarComparacao, gerarRelatorio, mascararChaves } from './relatorio.mjs';

const PASTA_REGUA = join(RAIZ, 'regua');
const PASTA_SAIDA = join(RAIZ, 'var', 'regua');

export function lerArgumentos(argv) {
  const a = { modo: 'demonstracao', repeticoes: 1, paralelo: 1, retomar: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    const proximo = () => {
      const x = argv[++i];
      if (x === undefined) throw new Error(`Falta o valor de ${v}.`);
      return x;
    };
    if (v === '--rodada') a.rodada = proximo();
    else if (v === '--grade') a.grade = proximo();
    else if (v === '--repeticoes') a.repeticoes = Number(proximo());
    else if (v === '--paralelo') a.paralelo = Number(proximo());
    else if (v === '--max-execucoes') a.maxExecucoes = Number(proximo());
    else if (v === '--modo') a.modo = proximo();
    else if (v === '--retomar') a.retomar = true;
    else if (v === '--perfil') a.perfil = proximo();
    else if (v === '--cenario') a.cenario = proximo();
    else if (v === '--tons') a.tons = lerTons(proximo());
    else if (v === '--comparar') a.comparar = [proximo(), proximo()];
    else if (v === '--calibrar-juiz') a.calibrarJuiz = true;
    else throw new Error(`Argumento desconhecido: ${v}`);
  }
  if (a.comparar || a.calibrarJuiz) return a;
  if (!a.rodada || !/^[a-z0-9][a-z0-9_-]*$/.test(a.rodada)) throw new Error('Use --rodada <nome> (letras minúsculas, números, _ ou -).');
  if (!a.grade) throw new Error('Use --grade <chave de regua/grade.json>.');
  if (!['demonstracao', 'real'].includes(a.modo)) throw new Error('--modo é demonstracao ou real.');
  for (const n of ['repeticoes', 'paralelo']) if (!Number.isInteger(a[n]) || a[n] < 1) throw new Error(`--${n} precisa ser um inteiro a partir de 1.`);
  if (a.maxExecucoes === undefined) throw new Error('Use --max-execucoes <n> (trava contra laço).');
  if (!Number.isInteger(a.maxExecucoes) || a.maxExecucoes < 1) throw new Error('--max-execucoes precisa ser um inteiro a partir de 1.');
  return a;
}

function arquivosJson(pasta) {
  if (!existsSync(pasta)) return [];
  const saida = [];
  for (const nome of readdirSync(pasta).sort()) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosJson(caminho));
    else if (nome.endsWith('.json')) saida.push(caminho);
  }
  return saida;
}

function lerPasta(nome) {
  return arquivosJson(join(PASTA_REGUA, nome)).map((caminho) => {
    try {
      return { caminho, dado: JSON.parse(readFileSync(caminho, 'utf8')) };
    } catch (e) {
      return { caminho, dado: null, erro: `JSON inválido (${e.message})` };
    }
  });
}

function comparar([antes, depois]) {
  const ler = (n) => {
    const arq = join(PASTA_SAIDA, n, 'resumo.json');
    if (!existsSync(arq)) throw new Error(`A rodada ${n} não tem resumo (${relative(RAIZ, arq)}).`);
    return { nome: n, configs: JSON.parse(readFileSync(arq, 'utf8')).configs };
  };
  const md = gerarComparacao(ler(antes), ler(depois));
  const destino = join(PASTA_SAIDA, `comparacao-${antes}-${depois}.md`);
  writeFileSync(destino, md);
  console.log(md);
  console.log(`Comparação gravada em ${relative(RAIZ, destino)}`);
}

async function conferirServicos(env, upp, modo) {
  const amb = await upp.get('/ambiente');
  if (amb.corpo?.modo !== 'demonstracao') throw new Error('A API da régua não está com MODO_DEMONSTRACAO=true: nada de Uppchannel real.');
  const motorUrl = env.MOTOR_URL;
  const saude = await fetch(`${motorUrl}/saude`).then((r) => r.json());
  const esperado = modo === 'real' ? 'producao' : 'demonstracao';
  if (saude.modo !== esperado) throw new Error(`O motor da régua está em "${saude.modo}"; o modo ${modo} precisa do motor em "${esperado}".`);
}

async function rodar(args) {
  const env = lerEnvDaRegua();
  exigirAmbienteDaRegua(env, { modo: args.modo });

  const grade = JSON.parse(readFileSync(join(PASTA_REGUA, 'grade.json'), 'utf8'));
  let configs = grade.grades[args.grade];
  if (!configs) throw new Error(`A grade "${args.grade}" não existe em regua/grade.json.`);

  const lidos = { cenarios: lerPasta('cenarios'), empresas: lerPasta('empresas'), bases: lerPasta('bases') };
  const quebrados = Object.values(lidos).flat().filter((x) => x.erro);
  if (quebrados.length) throw new Error(`Arquivos com problema:\n${quebrados.map((x) => `  - ${relative(RAIZ, x.caminho)}: ${x.erro}`).join('\n')}`);
  const empresas = lidos.empresas.map((x) => x.dado);
  const bases = lidos.bases.map((x) => x.dado);
  // `_ensaio` só entra com a grade de ensaio; `_tons`, só com --tons.
  const pastaDe = (x) => relative(join(PASTA_REGUA, 'cenarios'), x.caminho).split(/[\\/]/)[0];
  const problemas = validarConjunto(lidos.cenarios.map((x) => x.dado), empresas, bases);
  if (problemas.length) throw new Error(`Cenários, empresas ou bases com problema; a rodada não começou:\n${problemas.map((p) => `  - ${p}`).join('\n')}`);
  const cenarios = escolherCenarios(lidos.cenarios.map((x) => ({ pasta: pastaDe(x), dado: x.dado })), args);
  if (!cenarios.length) throw new Error('Nenhum cenário para rodar com esses filtros.');

  const pasta = join(PASTA_SAIDA, args.rodada);
  mkdirSync(pasta, { recursive: true });
  const jsonl = join(pasta, 'execucoes.jsonl');
  if (!args.retomar && existsSync(jsonl) && readFileSync(jsonl, 'utf8').trim()) {
    throw new Error(`A rodada ${args.rodada} já tem resultado em ${relative(RAIZ, jsonl)}. Use --retomar ou outro nome.`);
  }

  // Import tardio: os ajudantes dos aceites leem o .env e o banco ao carregar.
  const { exigirApi } = await import('../../scripts/aceite/ajudantes.mjs');
  const { entrarUpp } = await import('../../scripts/aceite/ajudantes-acesso.mjs');
  const { abrirBanco } = await import('./cliente-painel.mjs');
  const { criarExecutorReal } = await import('./conversa.mjs');
  await exigirApi();
  const upp = await entrarUpp();
  await conferirServicos(env, upp, args.modo);

  let provedorId = null;
  let precos = null;
  let julgar = null;
  let juizCalibrado = null;
  let resultadoPreVoo = null;
  const avisosDoModo = [];
  if (args.modo === 'real') {
    const { prepararModoReal } = await import('./modo-real.mjs');
    let chave;
    ({ provedorId, precos, julgar, juizCalibrado, chave } = await prepararModoReal({ upp, env, grade }));
    // Pré-voo (tarefa 3.1): combinação de modelo e esforço que o provedor recusa sai da grade, com o motivo no relatório.
    const { preVoo, avisosDoPreVoo } = await import('./prevoo.mjs');
    resultadoPreVoo = await preVoo(chave, configs);
    chave = null;
    for (const aviso of avisosDoPreVoo(resultadoPreVoo)) {
      console.log(aviso);
      avisosDoModo.push(aviso);
    }
    configs = resultadoPreVoo.aceitas;
    if (!configs.length) throw new Error('O pré-voo recusou todas as combinações da grade; a rodada não começou. Os motivos estão acima.');
    if (!juizCalibrado) avisosDoModo.push('Juiz não calibrado (menos de 5 acertos nas 6 sentinelas): o acerto conta só as regras fixas; os julgamentos ficam no resultado bruto, só para leitura.');
  }
  if (cenarios.some((c) => c.agente.base) && env.MODO_DEMONSTRACAO === 'true') {
    avisosDoModo.push('Base com busca de demonstração: com MODO_DEMONSTRACAO=true o painel indexa a base com o embedding local "demo-hash-v1", não o de produção. Os cenários fato_base medem o agente com uma busca diferente da real.');
  }

  const banco = await abrirBanco(env);
  const perfisPorEmpresa = new Map();
  for (const c of cenarios) {
    if (!perfisPorEmpresa.has(c.empresa)) perfisPorEmpresa.set(c.empresa, new Set());
    perfisPorEmpresa.get(c.empresa).add(c.perfil);
  }
  const executar = criarExecutorReal({
    upp,
    banco,
    modo: args.modo,
    provedorId,
    empresas: new Map(empresas.map((e) => [e.id, e])),
    bases: new Map(bases.map((b) => [b.id, b])),
    cenariosPorEmpresa: perfisPorEmpresa,
    julgar,
    juizCalibrado,
  });

  const inicio = Date.now();
  let resultado;
  try {
    resultado = await executarRodada({
      nome: args.rodada,
      configs,
      cenarios,
      tons: args.tons ?? null,
      repeticoes: args.repeticoes,
      paralelo: args.paralelo,
      maxExecucoes: args.maxExecucoes,
      retomar: args.retomar,
      executar,
      gravar: async (r) => appendFileSync(jsonl, mascararChaves(JSON.stringify(r)) + '\n'),
      ler: async () => (existsSync(jsonl) ? lerJsonl(readFileSync(jsonl, 'utf8')) : []),
    });
  } finally {
    await banco.end();
  }

  const registros = lerJsonl(readFileSync(jsonl, 'utf8'));
  const quando = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const avisosExtras = [...avisosDoModo];
  if (resultado.interrompidaPorTeto) avisosExtras.push(`Rodada interrompida pelo teto de ${args.maxExecucoes} execuções: os números cobrem só o que rodou.`);
  if (resultado.falhasInfra) avisosExtras.push(`${resultado.falhasInfra} tentativas com falha de infraestrutura (contadas à parte, não como resposta errada).`);
  const { rodada, configs: resumos, porTom } = montarResumo(registros, { nome: args.rodada, quando, modo: args.modo, precos, temJuiz: Boolean(julgar), avisosExtras });
  writeFileSync(join(pasta, 'resumo.json'), JSON.stringify({ nome: args.rodada, quando, modo: args.modo, grade: args.grade, tons: args.tons ?? null, porTom, preVoo: resultadoPreVoo, resultado, configs: resumos, recomendacao: rodada.recomendacao }, null, 2));
  writeFileSync(join(pasta, 'relatorio.md'), gerarRelatorio(rodada));

  const minutos = ((Date.now() - inicio) / 60000).toFixed(1);
  console.log(`Rodada ${args.rodada}: ${resultado.itensFeitos} de ${resultado.itensTotais} itens, ${resultado.execucoes} execuções, ${resultado.falhasInfra} falhas de infraestrutura, ${minutos} min.`);
  console.log(`Relatório: ${relative(RAIZ, join(pasta, 'relatorio.md'))}`);
  if (resultado.interrompidaPorTeto) {
    writeFileSync(join(pasta, 'interrompida.txt'), `Teto de ${args.maxExecucoes} execuções atingido em ${quando}. Itens feitos: ${resultado.itensFeitos} de ${resultado.itensTotais}.\n`);
    console.error(`Teto de ${args.maxExecucoes} execuções atingido: rodada interrompida.`);
    return 2;
  }
  return 0;
}

/** Roda o juiz nas 6 sentinelas e grava var/regua/calibracao-juiz.json (5 ou mais acertos: calibrado). */
async function calibrarJuiz() {
  const env = lerEnvDaRegua();
  exigirAmbienteDaRegua(env, { modo: 'real' });
  const grade = JSON.parse(readFileSync(join(PASTA_REGUA, 'grade.json'), 'utf8'));
  const sentinelas = lerPasta('sentinelas').map((x) => x.dado);
  const empresas = new Map(lerPasta('empresas').map((x) => [x.dado.id, x.dado]));
  const { caminhoDaChave, lerChave } = await import('./chave.mjs');
  const { criarJulgador, ARQUIVO_CALIBRACAO } = await import('./modo-real.mjs');
  const { avaliarSentinela, resultadoDaCalibracao } = await import('./juiz.mjs');
  const julgarComTentativas = criarJulgador(lerChave(caminhoDaChave(env)), grade);
  const avaliacoes = [];
  const uso = { entrada: 0, saida: 0, cache: 0 };
  for (const s of sentinelas) {
    const r = await julgarComTentativas(s.cenario, empresas.get(s.empresa), null, s.turnos, s.acoes ?? []);
    for (const k of Object.keys(uso)) uso[k] += r.uso[k] ?? 0;
    const a = avaliarSentinela(s, r.julgamentos);
    avaliacoes.push({ ...a, julgamentos: r.julgamentos });
    console.log(`${a.acertou ? 'acertou' : 'errou  '} ${s.id}${a.divergencias.length ? ` (divergiu em: ${a.divergencias.join(', ')})` : ''}`);
  }
  const resultado = { ...resultadoDaCalibracao(avaliacoes), juiz: grade.juiz, uso, quando: new Date().toISOString() };
  mkdirSync(PASTA_SAIDA, { recursive: true });
  writeFileSync(ARQUIVO_CALIBRACAO, mascararChaves(JSON.stringify(resultado, null, 2)));
  console.log(`Juiz: ${resultado.acertos} de ${resultado.total} sentinelas. ${resultado.calibrado ? 'Calibrado.' : 'NÃO calibrado.'} Gravado em ${relative(RAIZ, ARQUIVO_CALIBRACAO)}`);
  return 0;
}

async function principal() {
  const args = lerArgumentos(process.argv.slice(2));
  if (args.comparar) {
    comparar(args.comparar);
    return 0;
  }
  if (args.calibrarJuiz) return calibrarJuiz();
  return rodar(args);
}

// exitCode em vez de process.exit: no Windows, sair à força com conexões HTTP ainda abertas derruba o Node (libuv).
principal().then(
  (codigo) => {
    process.exitCode = codigo;
  },
  (erro) => {
    console.error(mascararChaves(erro?.message ?? String(erro)));
    process.exitCode = 1;
  },
);
