/** Deixa passar um aviso por chave a cada janela (ex.: "sem agente" por conversa), sem inundar a auditoria. */
export class JanelaDeAvisos {
  private readonly ultimo = new Map<string, number>();

  constructor(private readonly janelaMs: number) {}

  /** `true` se este aviso deve ser registrado agora. */
  permitir(chave: string, agoraMs: number = Date.now()): boolean {
    const anterior = this.ultimo.get(chave);
    if (anterior !== undefined && agoraMs - anterior < this.janelaMs) return false;
    this.ultimo.set(chave, agoraMs);
    if (this.ultimo.size > 5000) {
      for (const [k, v] of this.ultimo) if (agoraMs - v >= this.janelaMs) this.ultimo.delete(k);
    }
    return true;
  }
}
