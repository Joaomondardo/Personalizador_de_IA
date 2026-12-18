/**
 * Contador de execuções simultâneas por chave (empresa), neste processo. A reserva é SÍNCRONA (confere e soma sem
 * `await` no meio), então duas chamadas no mesmo instante nunca passam do limite. Em vários processos o limite vale
 * por processo (registrado em docs/architecture.md, "Exceções").
 */
export class LimiteSimultaneo {
  private readonly emUso = new Map<string, number>();

  constructor(private readonly maximo: number) {}

  /** Devolve a função que libera a vaga, ou `null` se a chave já está no limite. A liberação é idempotente. */
  reservar(chave: string): (() => void) | null {
    const atual = this.emUso.get(chave) ?? 0;
    if (atual >= this.maximo) return null;
    this.emUso.set(chave, atual + 1);
    let liberada = false;
    return () => {
      if (liberada) return;
      liberada = true;
      const n = (this.emUso.get(chave) ?? 1) - 1;
      if (n <= 0) this.emUso.delete(chave);
      else this.emUso.set(chave, n);
    };
  }

  emUsoDe(chave: string): number {
    return this.emUso.get(chave) ?? 0;
  }
}
