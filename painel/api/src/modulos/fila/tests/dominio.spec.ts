import { describe, expect, it } from 'vitest';
import { calcularAtrasoMs } from '../domain/backoff';
import { LimitadorTaxa } from '../domain/limitador-taxa';

describe('backoff exponencial com jitter', () => {
  it('dobra a cada tentativa e respeita o jitter de 50% a 100%', () => {
    expect(calcularAtrasoMs(1, 1)).toBe(2000);
    expect(calcularAtrasoMs(1, 0)).toBe(1000);
    expect(calcularAtrasoMs(2, 1)).toBe(4000);
    expect(calcularAtrasoMs(4, 1)).toBe(16000);
  });

  it('tem teto de 5 minutos', () => {
    expect(calcularAtrasoMs(20, 1)).toBe(300_000);
    expect(calcularAtrasoMs(20, 0)).toBe(150_000);
  });

  it('com sorteio real fica dentro da faixa', () => {
    for (let i = 0; i < 50; i++) {
      const ms = calcularAtrasoMs(3);
      expect(ms).toBeGreaterThanOrEqual(4000);
      expect(ms).toBeLessThanOrEqual(8000);
    }
  });
});

describe('limitador de taxa por chave', () => {
  it('espaça as chamadas e isola as chaves', async () => {
    let agora = 0;
    const esperas: number[] = [];
    const limitador = new LimitadorTaxa(() => agora, async (ms) => void esperas.push(ms));
    await limitador.aguardar('uppchannel:a', 2); // 500 ms entre chamadas
    await limitador.aguardar('uppchannel:a', 2);
    await limitador.aguardar('uppchannel:a', 2);
    await limitador.aguardar('uppchannel:b', 2);
    expect(esperas).toEqual([500, 1000]);
    agora = 5000;
    await limitador.aguardar('uppchannel:a', 2);
    expect(esperas).toEqual([500, 1000]);
  });
});
