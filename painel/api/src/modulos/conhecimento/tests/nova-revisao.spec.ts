import { describe, expect, it } from 'vitest';
import { aplicarDelta, type ItemRef, resumirDelta } from '../domain/nova-revisao';

const ref = (n: number, logico = n): ItemRef => ({ itemId: `item-${n}`, itemLogicoId: `logico-${logico}` });

describe('nova revisão (delta sobre a anterior)', () => {
  const base = [ref(1), ref(2)];

  it('adicionar copia a anterior e inclui o item', () => {
    expect(aplicarDelta(base, { tipo: 'ADICIONAR', item: ref(3) })).toEqual([ref(1), ref(2), ref(3)]);
  });

  it('editar substitui o item pelo novo, com o mesmo item lógico, na mesma posição', () => {
    const novo: ItemRef = { itemId: 'item-9', itemLogicoId: 'logico-1' };
    expect(aplicarDelta(base, { tipo: 'SUBSTITUIR', item: novo })).toEqual([novo, ref(2)]);
  });

  it('arquivar tira o item da revisão seguinte', () => {
    expect(aplicarDelta(base, { tipo: 'REMOVER', itemLogicoId: 'logico-1' })).toEqual([ref(2)]);
  });

  it('não altera a lista recebida (revisão anterior é imutável)', () => {
    const copia = structuredClone(base);
    aplicarDelta(base, { tipo: 'REMOVER', itemLogicoId: 'logico-1' });
    aplicarDelta(base, { tipo: 'ADICIONAR', item: ref(3) });
    expect(base).toEqual(copia);
  });

  it('recusa adicionar item lógico repetido e editar ou arquivar item que não está na revisão', () => {
    expect(() => aplicarDelta(base, { tipo: 'ADICIONAR', item: { itemId: 'x', itemLogicoId: 'logico-1' } })).toThrow(/já faz parte/);
    expect(() => aplicarDelta(base, { tipo: 'SUBSTITUIR', item: ref(7) })).toThrow(/não está/);
    expect(() => aplicarDelta(base, { tipo: 'REMOVER', itemLogicoId: 'logico-7' })).toThrow(/não está/);
  });

  it('gera um resumo curto do que mudou', () => {
    expect(resumirDelta('ADICIONAR', 'manual.pdf')).toBe('Item adicionado: manual.pdf');
    expect(resumirDelta('SUBSTITUIR', 'Qual o horário?')).toBe('Item editado: Qual o horário?');
    expect(resumirDelta('REMOVER', 'a'.repeat(300)).length).toBeLessThanOrEqual(200);
  });
});
