import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import type { ProvedorAdmin } from '../../domain/provedor';
import { paraProvedorAdmin } from '../../domain/services/visoes-provedor';
import { PROVEDORES_REPOSITORIO, type ProvedoresRepositorio } from '../ports/provedores-repositorio.port';

@Injectable()
export class ListarProvedoresUseCase {
  constructor(@Inject(PROVEDORES_REPOSITORIO) private readonly repositorio: ProvedoresRepositorio) {}

  async executar(ctx: ContextoAcesso): Promise<ProvedorAdmin[]> {
    // SEC-3: a checagem de MASTER não depende só do guard da rota.
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    return (await this.repositorio.listar(ctx)).map(paraProvedorAdmin);
  }
}
