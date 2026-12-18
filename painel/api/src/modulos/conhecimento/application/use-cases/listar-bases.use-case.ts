import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { FiltroBases, ResumoBase } from '../../domain/tipos';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';

@Injectable()
export class ListarBasesUseCase {
  constructor(@Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio) {}

  executar(ctx: ContextoAcesso, filtro: FiltroBases): Promise<ResumoBase[]> {
    ctx.exigirTenant();
    return this.repositorio.listarBases(ctx, filtro);
  }
}
