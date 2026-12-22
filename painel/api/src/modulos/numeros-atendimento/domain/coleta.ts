export type SituacaoColeta = 'ok' | 'parcial' | 'falhou' | 'token_invalido';

/** Até onde as leituras chegaram. Cada coleta grava o seu, partindo do da anterior: uma falha nunca faz perder o ponto de continuação. */
export interface PontoDaColeta {
  /** Última vez em que a foto dos abertos foi trocada e em que os recentes foram lidos até o fim. */
  fotoEm: Date | null;
  recentesEm: Date | null;
  /** Dia (AAAA-MM-DD) de criação em que a próxima coleta continua; `null` = começar do início da janela. */
  recentesContinuaDe: string | null;
  releituraContinuaDe: string | null;
  /** Dia em que a releitura longa terminou pela última vez. */
  releituraConcluidaEm: string | null;
}

export const PONTO_INICIAL: Readonly<PontoDaColeta> = Object.freeze({ fotoEm: null, recentesEm: null, recentesContinuaDe: null, releituraContinuaDe: null, releituraConcluidaEm: null });

export interface ResultadoColeta {
  situacao: SituacaoColeta;
  /** Código curto; `null` só em `ok`. Nunca o token nem o corpo da resposta. */
  motivo: string | null;
  chamadas: number;
  paginas: number;
  atendimentosLidos: number;
}

export interface Coleta extends ResultadoColeta, PontoDaColeta {
  iniciadaEm: Date;
  terminadaEm: Date;
}
