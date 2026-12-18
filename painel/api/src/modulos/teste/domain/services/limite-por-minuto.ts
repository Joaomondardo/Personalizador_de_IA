/**
 * Janela deslizante em memória: no máximo `maximo` tentativas por chave dentro de `janelaMs`. A conferência e o registro são SÍNCRONOS
 * (sem `await` no meio). Vale por processo (exceção já registrada em docs/architecture.md, "Exceções"). Tentativa recusada NÃO entra na janela.
 * Não dá para usar o `@Throttle`: o ThrottlerGuard roda antes da sessão, sem usuário para chavear.
 */
export class LimitePorMinuto {
  private readonly marcas = new Map<string, number[]>();

  constructor(
    private readonly maximo: number,
    private readonly janelaMs: number,
    private readonly agora: () => number = Date.now,
  ) {}

  /** `null` = liberada (e registrada). Senão, quantos segundos faltam para a mais antiga sair da janela. */
  tentar(chave: string): { aguardarSegundos: number } | null {
    const t = this.agora();
    const recentes = (this.marcas.get(chave) ?? []).filter((m) => t - m < this.janelaMs);
    if (recentes.length >= this.maximo) {
      this.marcas.set(chave, recentes);
      return { aguardarSegundos: Math.max(1, Math.ceil((recentes[0]! + this.janelaMs - t) / 1000)) };
    }
    recentes.push(t);
    this.marcas.set(chave, recentes);
    if (this.marcas.size > 1000) this.podar(t);
    return null;
  }

  private podar(t: number): void {
    for (const [chave, marcas] of this.marcas) if (marcas.every((m) => t - m >= this.janelaMs)) this.marcas.delete(chave);
  }
}
