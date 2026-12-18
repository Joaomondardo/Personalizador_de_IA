import { describe, expect, it } from 'vitest';
import type { EventoDominio } from '../../../compartilhado/domain/evento';
import { deveEntregar, formatarSse } from '../domain/entrega';

const evento = (e: Partial<EventoDominio> = {}): EventoDominio => ({ nome: 'item.status', tenantId: 'A', dados: { itemId: '1' }, ...e });
const a1 = { tenantId: 'A', usuarioId: 'u1' };

describe('entrega SSE', () => {
  it('entrega só dentro do tenant', () => {
    expect(deveEntregar(evento(), a1)).toBe(true);
    expect(deveEntregar(evento({ tenantId: 'B' }), a1)).toBe(false);
    expect(deveEntregar(evento({ tenantId: null }), a1)).toBe(false);
  });

  it('evento com usuário vai só a ele', () => {
    expect(deveEntregar(evento({ usuarioId: 'u1' }), a1)).toBe(true);
    expect(deveEntregar(evento({ usuarioId: 'u2' }), a1)).toBe(false);
  });

  it('eventos internos nunca saem', () => {
    expect(deveEntregar(evento({ nome: 'conhecimento.base_revisada' }), a1)).toBe(false);
    expect(deveEntregar(evento({ nome: 'acesso.negado' }), a1)).toBe(false);
  });

  it('formata o quadro SSE', () => {
    expect(formatarSse(7, 'item.status', { a: 1 })).toBe('id: 7\nevent: item.status\ndata: {"a":1}\n\n');
  });
});
