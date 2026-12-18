import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { Habilidade, ResultadoChaves } from '../../domain/habilidade';

export { ehFuncional } from '../../domain/habilidade';
export type { Habilidade, MotivoChaveInvalida, ResultadoChaves, TipoHabilidade } from '../../domain/habilidade';

export interface HabilidadesApi {
  /** Catálogo ordenado. Com `apenasFuncionais`, só as implementadas e habilitadas. */
  listar(ctx: ContextoAcesso, opcoes?: { apenasFuncionais?: boolean }): Promise<Habilidade[]>;
  /** Separa as chaves usáveis das inválidas (inexistentes, não implementadas ou desabilitadas). */
  validarChaves(ctx: ContextoAcesso, chaves: string[]): Promise<ResultadoChaves>;
}

export const HabilidadesApi = Symbol('HabilidadesApi');
