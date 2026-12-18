/** Janela anti-replay do webhook (docs/architecture.md, seção 7). */
export const JANELA_ANTI_REPLAY_MS = 10 * 60 * 1000;

export function dentroDaJanela(recebidoEm: Date, agora: Date, janelaMs: number = JANELA_ANTI_REPLAY_MS): boolean {
  return Math.abs(agora.getTime() - recebidoEm.getTime()) <= janelaMs;
}
