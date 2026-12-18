// Embedding de demonstração "demo-hash-v1" (contrato/README.md, seção 4).
// A mesma regra está implementada no motor (motor/motor/embedding_demo.py); os casos em
// contrato/embedding-demo-casos.json garantem que as duas implementações concordam.

export const MODELO_DEMO = 'demo-hash-v1';
export const DIMENSOES = 1536;

const PALAVRAS_VAZIAS = new Set(
  (
    'que para com uma por mais como mas foi ele das tem seu sua ser quando muito nos isso ela entre ' +
    'era depois sem mesmo aos ter seus quem nas esse eles esta estao voce tinha foram essa num nem ' +
    'suas meu minha numa pelos elas qual lhe deles essas esses pelas este dele sobre tambem pelo pela ' +
    'ate isto aquele aquela dos the and quais onde voces nosso nossa'
  ).split(' '),
);

export function tokenizar(texto: string): string[] {
  const limpo = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return (limpo.match(/[a-z0-9]+/g) ?? []).filter((t) => t.length >= 3 && !PALAVRAS_VAZIAS.has(t));
}

export function fnv1a32(token: string): number {
  let h = 0x811c9dc5;
  for (const byte of Buffer.from(token, 'utf8')) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Componentes não normalizados, ordenados por índice: [[indice, valor], ...]. */
export function componentes(texto: string): Array<[number, number]> {
  const mapa = new Map<number, number>();
  for (const token of tokenizar(texto)) {
    const h = fnv1a32(token);
    const indice = h % DIMENSOES;
    const sinal = h >>> 31 === 1 ? -1 : 1;
    mapa.set(indice, (mapa.get(indice) ?? 0) + sinal);
  }
  return [...mapa.entries()].filter(([, v]) => v !== 0).sort((a, b) => a[0] - b[0]);
}

export function embeddingDemo(texto: string): number[] {
  const vetor = new Array<number>(DIMENSOES).fill(0);
  let soma = 0;
  for (const [indice, valor] of componentes(texto)) {
    vetor[indice] = valor;
    soma += valor * valor;
  }
  if (soma === 0) {
    vetor[0] = 1;
    return vetor;
  }
  const norma = Math.sqrt(soma);
  return vetor.map((v) => v / norma);
}
