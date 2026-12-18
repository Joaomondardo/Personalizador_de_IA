import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import type { Habilidade } from '../../domain/habilidade';
import { ListarHabilidadesUseCase } from './listar-habilidades.use-case';

/** `GET /skills`: catálogo bruto, só para MASTER concedido (SEC-3). `HabilidadesApi` segue pelo `ListarHabilidadesUseCase`, sem esta checagem. */
@Injectable()
export class ListarCatalogoHabilidadesUseCase {
  constructor(private readonly listar: ListarHabilidadesUseCase) {}

  async executar(ctx: ContextoAcesso): Promise<Habilidade[]> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    return this.listar.executar(ctx);
  }
}
