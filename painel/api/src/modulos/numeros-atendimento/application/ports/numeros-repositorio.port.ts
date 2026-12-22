import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { LinhaAgora, LinhaDiaria } from '../../domain/agregacao';
import type { Coleta, PontoDaColeta } from '../../domain/coleta';

export const NUMEROS_REPOSITORIO = Symbol('NUMEROS_REPOSITORIO');

export interface NumerosRepositorio {
  /** Valor cru do setting `gestores.numeros`. */
  lerConfiguracao(): Promise<unknown>;
  /** Empresas ativas com algum agente não arquivado que use a habilidade e sem coleta iniciada depois de `antesDe`. */
  empresasParaColetar(o: { exigirToken: boolean; antesDe: Date }): Promise<string[]>;
  ultimoPonto(ctx: ContextoAcesso): Promise<PontoDaColeta | null>;
  /** Troca a foto inteira da empresa, numa transação. */
  trocarFoto(ctx: ContextoAcesso, coletadoEm: Date, linhas: readonly LinhaAgora[]): Promise<void>;
  /** Troca, numa transação, tudo o que veio de atendimentos criados de `de` a `ate` (os dois incluídos). */
  trocarDias(ctx: ContextoAcesso, de: string, ate: string, linhas: readonly LinhaDiaria[]): Promise<void>;
  registrarColeta(ctx: ContextoAcesso, coleta: Coleta): Promise<void>;
}
