import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { MENSAGEM_BASE_NAO_ENCONTRADA } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import type { RevisaoComAutor } from './dto';

@Injectable()
export class ListarRevisoesUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string): Promise<RevisaoComAutor[]> {
    ctx.exigirTenant();
    if (!(await this.repositorio.obterBase(ctx, baseId))) throw new ErroNaoEncontrado(MENSAGEM_BASE_NAO_ENCONTRADA, 'BASE_NAO_ENCONTRADA');
    return this.repositorio.listarRevisoes(ctx, baseId);
  }
}
