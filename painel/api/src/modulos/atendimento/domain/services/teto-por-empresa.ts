/** Chave do setting global (`settings`) com o teto de mensagens aceitas por minuto por empresa. */
export const CHAVE_TETO_WEBHOOK_EMPRESA = 'webhook.teto_por_minuto_empresa';
/** Teto padrão (decisão do dono do produto): vale sem a linha no banco e para valor inválido. */
export const TETO_WEBHOOK_EMPRESA_PADRAO = 300;
export const JANELA_TETO_MS = 60_000;
const TETO_MAXIMO = 1_000_000;

/** Setting ausente, não inteiro ou fora de 1..1.000.000 cai no padrão (0 bloquearia a empresa inteira). */
export function normalizarTetoEmpresa(valor: unknown): number {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= TETO_MAXIMO ? n : TETO_WEBHOOK_EMPRESA_PADRAO;
}

export interface ResultadoTeto {
  permitido: boolean;
  /** Segundos até a janela virar (mínimo 1); só faz sentido quando `permitido` é falso. */
  aguardarSegundos: number;
}

/**
 * Teto de eventos aceitos por chave (empresa) em janela FIXA de 60 s, aberta pelo primeiro evento aceito da chave.
 * Janela fixa: um contador por empresa e Retry-After exato; custo: no cruzamento de duas janelas cabem até 2x o teto em poucos segundos
 * (o teto limita o gasto médio por minuto, não o pico).
 * Estado em memória do processo: a API roda em um processo só. Com mais de uma instância o teto efetivo passa a ser por instância
 * (teria de ir para o banco ou Redis). Um reinício zera os contadores.
 */
export class TetoPorEmpresa {
  private readonly janelas = new Map<string, { inicio: number; contagem: number }>();

  /** Conta uma tentativa e diz se cabe no teto. Tentativa recusada não consome nada. */
  consumir(chave: string, limite: number, agoraMs: number = Date.now()): ResultadoTeto {
    let j = this.janelas.get(chave);
    if (!j || agoraMs - j.inicio >= JANELA_TETO_MS || agoraMs < j.inicio) {
      j = { inicio: agoraMs, contagem: 0 };
      this.janelas.set(chave, j);
      this.limpar(agoraMs);
    }
    if (j.contagem >= limite) return { permitido: false, aguardarSegundos: Math.max(1, Math.ceil((j.inicio + JANELA_TETO_MS - agoraMs) / 1000)) };
    j.contagem += 1;
    return { permitido: true, aguardarSegundos: 0 };
  }

  /** Remove janelas vencidas quando o mapa cresce (uma entrada por empresa que já recebeu evento). */
  private limpar(agoraMs: number): void {
    if (this.janelas.size <= 2000) return;
    for (const [k, v] of this.janelas) if (agoraMs - v.inicio >= JANELA_TETO_MS) this.janelas.delete(k);
  }
}
