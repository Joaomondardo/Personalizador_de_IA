import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { LinhaDia, LinhaFoto } from '../../domain/agregacao';
import type { Continuacao } from '../../domain/continuacao';
import type { SituacaoColeta } from '../../domain/numeros';

export interface ColetaAnterior {
  iniciadaEm: Date;
  continuacao: unknown;
  /** Dia (fuso da empresa) da última leitura diária que terminou. */
  ultimaDiaria: string | null;
}

/** Troca as linhas de todos os dias de criação de `de` (incluso) a `ate` (não incluso) por `linhas`. */
export interface TrocaDeDias {
  de: string;
  ate: string;
  linhas: LinhaDia[];
}

export interface GravacaoDaColeta {
  /** Nula = os abertos não foram lidos inteiros: a foto anterior fica. */
  foto: { coletadoEm: Date; linhas: LinhaFoto[] } | null;
  dias: TrocaDeDias[];
  coleta: {
    iniciadaEm: Date;
    terminadaEm: Date;
    situacao: SituacaoColeta;
    motivo: string | null;
    chamadas: number;
    paginas: number;
    atendimentosLidos: number;
    periodoEm: Date | null;
    diariaDia: string | null;
    continuacao: Continuacao | null;
  };
}

export interface ColetaNumerosRepositorio {
  lerAjustes(ctx: ContextoAcesso): Promise<unknown>;
  anterior(ctx: ContextoAcesso): Promise<ColetaAnterior | null>;
  /** Tudo numa transação: ou a coleta inteira aparece, ou nada. */
  gravar(ctx: ContextoAcesso, g: GravacaoDaColeta): Promise<void>;
}
