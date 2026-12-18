import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TabelaExpurgo } from '../../domain/prazos';

/** Acesso ao banco do expurgo por prazo. */
export interface RetencaoRepositorio {
  /** Valor cru de `retencao.dias` (ou `null` sem a linha). Quem chama normaliza. */
  lerPrazos(ctx: ContextoAcesso): Promise<unknown>;
  /** Chama `expurgar_vencidos(tabela, dias, lote)` e devolve quantas linhas apagou. O piso é aplicado pelo banco. */
  expurgar(ctx: ContextoAcesso, tabela: TabelaExpurgo, dias: number, lote: number): Promise<number>;
}

export const RETENCAO_REPOSITORIO = Symbol('RetencaoRepositorio');
