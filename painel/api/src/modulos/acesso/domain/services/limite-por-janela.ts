/**
 * Limite de eventos por chave numa janela deslizante, em memória (processo único hoje, C10). Usado no throttle de
 * revogação de OUTRO MASTER (SEC-5; valor técnico provisório: 3 por hora por responsável).
 */
export class LimitePorJanela {
  private readonly eventos = new Map<string, number[]>();

  constructor(
    private readonly limite: number,
    private readonly janelaMs: number,
  ) {}

  /** Devolve a vaga mais recente da chave (a operação que a consumiu não chegou a acontecer). */
  devolver(chave: string): void {
    this.eventos.get(chave)?.pop();
  }

  /** Consome uma vaga. `{ permitido: false, aguardarSegundos }` quando a janela está cheia (não consome). */
  tentar(chave: string, agoraMs: number = Date.now()): { permitido: true } | { permitido: false; aguardarSegundos: number } {
    const recentes = (this.eventos.get(chave) ?? []).filter((t) => agoraMs - t < this.janelaMs);
    if (recentes.length >= this.limite) {
      this.eventos.set(chave, recentes);
      const maisAntigo = recentes[0] ?? agoraMs;
      return { permitido: false, aguardarSegundos: Math.max(1, Math.ceil((maisAntigo + this.janelaMs - agoraMs) / 1000)) };
    }
    recentes.push(agoraMs);
    this.eventos.set(chave, recentes);
    if (this.eventos.size > 1000) for (const [k, v] of this.eventos) if (v.every((t) => agoraMs - t >= this.janelaMs)) this.eventos.delete(k);
    return { permitido: true };
  }
}
