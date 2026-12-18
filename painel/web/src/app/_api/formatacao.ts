// Constantes e conversoes da etapa "Formatacao da mensagem" (contrato: docs/arquitetura/formatacao-da-mensagem.md).

export const LIMITE_TOKENS_MIN = 200;
export const LIMITE_TOKENS_MAX = 4000;
export const LIMITE_TOKENS_PADRAO = 800;
/** O seletor de digitacao vai ate 10 s; o servidor ainda aceita ate 3600 por compatibilidade. */
export const ATRASO_MAX_SEGUNDOS = 10;

export interface EnvioConfig {
  modo: 'imediato' | 'atraso';
  atrasoSegundos: number;
}

/** Segundos efetivos de um `ia.envio` (imediato = 0). */
export function segundosDoEnvio(v: EnvioConfig | undefined | null): number {
  if (!v || v.modo !== 'atraso') return 0;
  return Number.isFinite(v.atrasoSegundos) && v.atrasoSegundos > 0 ? Math.trunc(v.atrasoSegundos) : 0;
}

/** "Imediatamente" = imediato/0; N segundos = atraso/N. */
export function envioDeSegundos(s: number): EnvioConfig {
  return s <= 0 ? { modo: 'imediato', atrasoSegundos: 0 } : { modo: 'atraso', atrasoSegundos: s };
}

export function rotuloAtraso(s: number): string {
  if (s <= 0) return 'Imediatamente';
  return s === 1 ? '1 segundo' : `${s} segundos`;
}

/** Opcoes de 0 a 10 s; um valor antigo acima de 10 e preservado como opcao extra. */
export function opcoesAtraso(atual: number): Array<{ valor: string; rotulo: string }> {
  const opcoes = Array.from({ length: ATRASO_MAX_SEGUNDOS + 1 }, (_, s) => ({ valor: String(s), rotulo: rotuloAtraso(s) }));
  if (atual > ATRASO_MAX_SEGUNDOS) opcoes.push({ valor: String(atual), rotulo: `${rotuloAtraso(atual)} (valor antigo)` });
  return opcoes;
}
