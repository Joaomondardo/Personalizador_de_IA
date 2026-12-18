import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { ResultadoChaves } from '../../domain/habilidade';
import { classificarChaves } from '../../domain/services/classificar-chaves';
import { HABILIDADES_REPOSITORIO, type HabilidadesRepositorio } from '../ports/habilidades-repositorio.port';

@Injectable()
export class ValidarChavesUseCase {
  constructor(@Inject(HABILIDADES_REPOSITORIO) private readonly repositorio: HabilidadesRepositorio) {}

  async executar(ctx: ContextoAcesso, chaves: string[]): Promise<ResultadoChaves> {
    return classificarChaves(await this.repositorio.listar(ctx), chaves);
  }
}
