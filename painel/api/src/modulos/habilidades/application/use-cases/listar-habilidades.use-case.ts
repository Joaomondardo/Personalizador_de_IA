import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ehFuncional, type Habilidade } from '../../domain/habilidade';
import { HABILIDADES_REPOSITORIO, type HabilidadesRepositorio } from '../ports/habilidades-repositorio.port';

@Injectable()
export class ListarHabilidadesUseCase {
  constructor(@Inject(HABILIDADES_REPOSITORIO) private readonly repositorio: HabilidadesRepositorio) {}

  async executar(ctx: ContextoAcesso, opcoes?: { apenasFuncionais?: boolean }): Promise<Habilidade[]> {
    const catalogo = await this.repositorio.listar(ctx);
    return opcoes?.apenasFuncionais ? catalogo.filter(ehFuncional) : catalogo;
  }
}
