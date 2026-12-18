export interface TempoRealApi {
  /** Quantidade de conexões SSE abertas (diagnóstico). */
  conexoesAbertas(): number;
}

export const TempoRealApi = Symbol('TempoRealApi');
