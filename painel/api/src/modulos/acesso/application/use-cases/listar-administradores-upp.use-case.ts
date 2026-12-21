import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import {
  ADMINISTRADORES_UPP_REPOSITORIO,
  type AdministradoresUppRepositorio,
} from '../../domain/repositories/administradores-upp-repositorio';
import type { PapelConcedido } from '../../domain/services/papel-da-sessao';

export interface ItemAdministradorUpp {
  pessoaId: string;
  pessoaRotulo: string;
  papel: PapelConcedido;
  concedidoEm: Date;
  concedidoPorNome: string;
  /** R-B5: concedido por operador (bootstrap ou quebra de vidro) = sem `responsavel_pessoa_id`; nunca decidido pelo texto. */
  concedidoPorOperador: boolean;
}

@Injectable()
export class ListarAdministradoresUppUseCase {
  constructor(@Inject(ADMINISTRADORES_UPP_REPOSITORIO) private readonly livro: AdministradoresUppRepositorio) {}

  async executar(ctx: ContextoAcesso): Promise<{ itens: ItemAdministradorUpp[] }> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    return { itens: await this.livro.listarVigentes(ctx) };
  }
}
