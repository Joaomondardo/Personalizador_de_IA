import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { Habilidade, ResultadoChaves } from '../../domain/habilidade';
import { ListarHabilidadesUseCase } from '../use-cases/listar-habilidades.use-case';
import { ValidarChavesUseCase } from '../use-cases/validar-chaves.use-case';
import type { HabilidadesApi } from './habilidades.api';

@Injectable()
export class HabilidadesApiService implements HabilidadesApi {
  constructor(
    private readonly listarUseCase: ListarHabilidadesUseCase,
    private readonly validarUseCase: ValidarChavesUseCase,
  ) {}

  listar(ctx: ContextoAcesso, opcoes?: { apenasFuncionais?: boolean }): Promise<Habilidade[]> {
    return this.listarUseCase.executar(ctx, opcoes);
  }

  validarChaves(ctx: ContextoAcesso, chaves: string[]): Promise<ResultadoChaves> {
    return this.validarUseCase.executar(ctx, chaves);
  }
}
