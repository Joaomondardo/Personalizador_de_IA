// Medidas por configuração e custo. Puro: recebe dados e devolve dados.

const arredondar = (n) => Math.round(n * 1e9) / 1e9;

export function mediana(numeros) {
  if (!numeros.length) return null;
  const s = [...numeros].sort((a, b) => a - b);
  const meio = Math.floor(s.length / 2);
  return s.length % 2 ? s[meio] : (s[meio - 1] + s[meio]) / 2;
}

// Percentil pelo posto mais próximo: o menor valor com pelo menos p% dos dados até ele.
export function percentil(numeros, p) {
  if (!numeros.length) return null;
  const s = [...numeros].sort((a, b) => a - b);
  const posto = Math.max(1, Math.ceil((p / 100) * s.length));
  return s[Math.min(posto, s.length) - 1];
}

// Preço por 1 milhão de tokens. A parte em cache está contida em `entrada` e paga o preço de cache.
export function custoDaExecucao(e, preco) {
  if (!preco) return null;
  const cache = Math.min(e.cache ?? 0, e.entrada ?? 0);
  const semCache = (e.entrada ?? 0) - cache;
  return arredondar((semCache * preco.entrada + cache * preco.cache + (e.saida ?? 0) * preco.saida) / 1_000_000);
}

// Recebe as execuções e conversas de UMA configuração.
// Conversa com `falhaInfra: true` não conta como rodada nem como errada (fica em conversasComFalhaInfra).
export function agregar(execucoes, conversas, preco) {
  const validas = execucoes.filter((e) => !e.falhaInfra);
  const rodadas = conversas.filter((c) => !c.falhaInfra);
  const certas = rodadas.filter((c) => c.certa).length;

  const porCategoria = {};
  for (const c of rodadas) {
    const cat = (porCategoria[c.categoria] ??= { total: 0, certas: 0 });
    cat.total += 1;
    if (c.certa) cat.certas += 1;
  }
  const acertoPorCategoria = Object.fromEntries(
    Object.entries(porCategoria).map(([k, v]) => [k, v.certas / v.total]),
  );

  const tokens = validas.map((e) => e.entrada + e.saida);
  const tempos = validas.map((e) => e.duracaoMs);
  const totalTokens = tokens.reduce((a, b) => a + b, 0);
  const entradaTotal = validas.reduce((a, e) => a + e.entrada, 0);
  const cacheTotal = validas.reduce((a, e) => a + (e.cache ?? 0), 0);

  let custoPorConversaCerta = null;
  if (preco && certas > 0) {
    const custoTotal = validas.reduce((a, e) => a + custoDaExecucao(e, preco), 0);
    custoPorConversaCerta = arredondar(custoTotal / certas);
  }

  return {
    config: conversas[0]?.config ?? execucoes[0]?.config ?? null,
    conversas: rodadas.length,
    certas,
    acerto: rodadas.length ? certas / rodadas.length : null,
    acertoPorCategoria,
    tokensPorMensagem: { mediana: mediana(tokens), p90: percentil(tokens, 90) },
    chamadasPorMensagem: validas.length ? validas.reduce((a, e) => a + e.chamadas, 0) / validas.length : null,
    parteComDesconto: entradaTotal > 0 ? cacheTotal / entradaTotal : 0,
    tempoPorMensagemMs: { mediana: mediana(tempos), p90: percentil(tempos, 90) },
    tokensPorConversaCerta: certas > 0 ? totalTokens / certas : null,
    custoPorConversaCerta,
    falhasInfra: execucoes.length - validas.length,
    conversasComFalhaInfra: conversas.length - rodadas.length,
  };
}
