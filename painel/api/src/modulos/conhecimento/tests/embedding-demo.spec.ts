import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { componentes, DIMENSOES, embeddingDemo, MODELO_DEMO } from '../infrastructure/embeddings/embedding-demo';

interface Caso {
  texto: string;
  componentes: Array<[number, number]>;
}

// Os mesmos casos são conferidos pelo motor Python (contrato/README.md, seção 4).
const casos: Caso[] = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', '..', '..', '..', 'contrato', 'embedding-demo-casos.json'), 'utf8'));

describe('embedding demo-hash-v1', () => {
  it('há casos de conferência', () => {
    expect(MODELO_DEMO).toBe('demo-hash-v1');
    expect(casos.length).toBeGreaterThan(3);
  });

  it.each(casos.map((c, i) => [i, c] as const))('caso %i bate com o contrato', (_i, caso) => {
    expect(componentes(caso.texto)).toEqual(caso.componentes);
  });

  it('gera vetor de 1536 dimensões com norma 1', () => {
    for (const c of casos) {
      const v = embeddingDemo(c.texto);
      expect(v).toHaveLength(DIMENSOES);
      expect(Math.sqrt(v.reduce((s, x) => s + x * x, 0))).toBeCloseTo(1, 9);
    }
  });

  it('texto sem tokens úteis vira vetor[0] = 1', () => {
    const v = embeddingDemo('a de o');
    expect(v[0]).toBe(1);
    expect(v.slice(1).every((x) => x === 0)).toBe(true);
  });
});
