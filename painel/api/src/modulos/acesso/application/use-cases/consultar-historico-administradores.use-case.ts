import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
  type PaginaHistorico,
} from '../../domain/repositories/administradores-upp-repositorio';

const LIMITE_PAGINA = 50;

@Injectable()
export class ConsultarHistoricoAdministradoresUseCase {
  constructor(@Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio) {}

  /** Mais novo primeiro, paginado por cursor opaco (a ordem do livro). */
  async executar(ctx: ContextoAcesso, cursor?: string): Promise<PaginaHistorico> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    return this.livro.historico(ctx, LIMITE_PAGINA, cursor);
  }
}
