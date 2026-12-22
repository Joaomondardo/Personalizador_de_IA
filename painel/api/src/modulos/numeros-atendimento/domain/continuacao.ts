import type { LinhaDia, LinhaFoto } from './agregacao';

/**
 * De onde a coleta seguinte continua quando o limite de páginas acaba. Guardada em `service_metrics_collections.continuacao`: só datas,
 * contagens e ids de equipe, atendente e canal. Datas em ISO, porque o valor passa por JSON.
 */
export interface Continuacao {
  versao: 1;
  abertos?: AbertosEmCurso;
  janela?: DiasEmCurso;
  diaria?: DiasEmCurso;
}

export interface AbertosEmCurso {
  iniciadaEm: string;
  /** Posição em `STATUS_ABERTOS`. */
  status: number;
  /** Criados a partir daqui ainda não foram contados; nulo = do começo. */
  desde: string | null;
  linhas: LinhaFoto[];
}

export interface DiasEmCurso {
  iniciadaEm: string;
  /** Primeiro dia de criação ainda não gravado, e o dia em que a leitura para (não incluso; nulo = até agora). */
  de: string;
  ate: string | null;
  desde: string;
  /** O que já foi contado do dia `de`. */
  linhas: LinhaDia[];
}

/** Abertos lidos há mais do que isto não se juntam aos de agora: a leitura recomeça. */
export const VALIDADE_ABERTOS_MS = 6 * 60 * 60_000;

/** Valor cru do banco. Versão desconhecida vale como nada a continuar: a leitura recomeça e chega aos mesmos números. */
export function lerContinuacao(valor: unknown): Continuacao {
  const c = valor as Continuacao | null;
  return c !== null && typeof c === 'object' && c.versao === 1 ? c : { versao: 1 };
}
