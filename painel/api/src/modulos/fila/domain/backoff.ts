const BASE_MS = 2_000;
const TETO_MS = 5 * 60_000;

/**
 * Atraso antes da próxima tentativa: exponencial (2 s, 4 s, 8 s...) limitado a 5 min, com jitter
 * de 50% a 100% para os retries de vários jobs não baterem juntos. `sorteio` em [0, 1).
 */
export function calcularAtrasoMs(tentativasFeitas: number, sorteio: number = Math.random()): number {
  const exponencial = Math.min(TETO_MS, BASE_MS * 2 ** Math.max(0, tentativasFeitas - 1));
  return Math.round(exponencial * (0.5 + sorteio * 0.5));
}
