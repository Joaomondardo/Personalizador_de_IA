/**
 * Limitador por chave (ex.: `uppchannel:<tenantId>`), em memória: espaça as chamadas em `1000 / rps` ms.
 * Vale por processo; com mais de um processo, trocar por controle no banco.
 */
export class LimitadorTaxa {
  private readonly proximoLivre = new Map<string, number>();

  constructor(
    private readonly agora: () => number = Date.now,
    private readonly dormir: (ms: number) => Promise<void> = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  ) {}

  async aguardar(chave: string, rps: number): Promise<void> {
    const intervalo = 1000 / Math.max(rps, 0.001);
    const agora = this.agora();
    const inicio = Math.max(agora, this.proximoLivre.get(chave) ?? 0);
    this.proximoLivre.set(chave, inicio + intervalo);
    if (inicio > agora) await this.dormir(inicio - agora);
  }
}
