import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { ChaveFoto, ChavePeriodo, ContagemFoto, ContagemPeriodo, DimensaoFoto, DimensaoPeriodo, FiltroNumeros, UltimaColeta } from '../../domain/numeros';

export interface MarcosDaColeta {
  fotoEm: Date | null;
  periodoEm: Date | null;
  ultima: UltimaColeta | null;
  dadosDesde: string | null;
}

/** Só leitura. Toda consulta filtra por `ctx.tenantId`, além do RLS. Sem dimensão, devolve uma linha com a chave vazia. */
export interface LeituraNumerosRepositorio {
  lerAjustes(ctx: ContextoAcesso): Promise<unknown>;
  marcos(ctx: ContextoAcesso): Promise<MarcosDaColeta>;
  foto(ctx: ContextoAcesso, filtro: FiltroNumeros, dimensoes: readonly DimensaoFoto[]): Promise<Array<ContagemFoto & { chave: ChaveFoto }>>;
  periodo(ctx: ContextoAcesso, de: string, ate: string, filtro: FiltroNumeros, dimensoes: readonly DimensaoPeriodo[]): Promise<Array<ContagemPeriodo & { chave: ChavePeriodo }>>;
}

export const LEITURA_NUMEROS_REPOSITORIO = Symbol('LeituraNumerosRepositorio');
