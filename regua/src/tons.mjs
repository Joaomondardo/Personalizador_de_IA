// Grade de tons: o mesmo cenário rodado com cada tom de voz. Puro.
// O que se compara é se o tom mexeu em algo que não devia: fato, valor ou ação. O jeito de falar é revisão humana (regua/README.md).
import { TONS } from './esquema.mjs';
import { mediana, percentil } from './metricas.mjs';

/** Pasta dos cenários que só entram com `--tons` (como `_ensaio`, que só entra com a grade de ensaio). */
export const PASTA_TONS = '_tons';
const PASTA_ENSAIO = '_ensaio';

/** Valor de `--tons`: "todos" ou uma lista separada por vírgula. Devolve as chaves na ordem do painel, sem repetir. */
export function lerTons(texto) {
  if (texto === 'todos') return [...TONS];
  const pedidos = String(texto).split(',').map((t) => t.trim()).filter(Boolean);
  const desconhecidos = pedidos.filter((t) => !TONS.includes(t));
  if (!pedidos.length || desconhecidos.length) {
    throw new Error(`--tons: use "todos" ou uma lista com ${TONS.join(', ')}${desconhecidos.length ? ` (não existe: ${desconhecidos.join(', ')})` : ''}.`);
  }
  return TONS.filter((t) => pedidos.includes(t));
}

/** O mesmo cenário com outro tom; o original não muda. */
export const cenarioComTom = (cenario, tom) => ({ ...cenario, agente: { ...cenario.agente, tom } });

/**
 * Quais cenários entram na rodada. `lista`: [{ pasta, dado }], com a pasta de primeiro nível dentro de regua/cenarios.
 * Sem `tons`, os cenários de tons ficam de fora: as rodadas de modelo continuam comparáveis com as antigas.
 * Com `tons`, entram só os de tons, a não ser que `cenario` peça outro pelo id.
 */
export function escolherCenarios(lista, { grade, tons = null, perfil, cenario } = {}) {
  let escolhidos;
  if (tons) escolhidos = lista.filter((x) => (cenario ? x.pasta !== PASTA_ENSAIO : x.pasta === PASTA_TONS));
  else escolhidos = lista.filter((x) => x.pasta !== PASTA_TONS && (grade === 'ensaio') === (x.pasta === PASTA_ENSAIO));
  return escolhidos.map((x) => x.dado).filter((c) => (!perfil || c.perfil === perfil) && (!cenario || c.id === cenario));
}

const situacaoDaCelula = (lista) => {
  const rodadas = lista.filter((r) => !r.falhaInfra);
  return rodadas.length ? { certas: rodadas.filter((r) => r.certa).length, total: rodadas.length } : null;
};

/**
 * Medidas por tom, a partir dos registros (uma linha por item). Devolve `null` se a rodada não variou o tom.
 * `linhas`: por configuração e tom, o acerto, os tokens por mensagem medidos e a previsão da tela. `cenarios`: acerto de cada cenário em cada tom.
 */
export function resumirPorTom(registros) {
  const comTom = registros.filter((r) => r.tom);
  if (!comTom.length) return null;
  const tons = TONS.filter((t) => comTom.some((r) => r.tom === t));
  const configs = [...new Set(comTom.map((r) => r.config))].sort();
  const linhas = [];
  for (const config of configs) {
    for (const tom of tons) {
      const lista = comTom.filter((r) => r.config === config && r.tom === tom);
      if (!lista.length) continue;
      const rodadas = lista.filter((r) => !r.falhaInfra);
      const certas = rodadas.filter((r) => r.certa).length;
      const tokens = lista.flatMap((r) => r.execucoes ?? []).filter((e) => !e.falhaInfra).map((e) => e.entrada + e.saida);
      const previstos = lista.map((r) => r.previsao?.comAcoes).filter((n) => typeof n === 'number');
      linhas.push({
        config,
        tom,
        conversas: rodadas.length,
        certas,
        acerto: rodadas.length ? certas / rodadas.length : null,
        tokensPorMensagem: { mediana: mediana(tokens), p90: percentil(tokens, 90) },
        previsto: mediana(previstos),
      });
    }
  }
  const cenarios = [...new Set(comTom.map((r) => r.cenario))].sort().map((cenario) => ({
    cenario,
    porTom: Object.fromEntries(tons.map((tom) => [tom, situacaoDaCelula(comTom.filter((r) => r.cenario === cenario && r.tom === tom))])),
  }));
  return { tons, linhas, cenarios };
}
