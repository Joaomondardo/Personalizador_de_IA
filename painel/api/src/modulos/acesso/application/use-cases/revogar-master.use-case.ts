import { Injectable } from '@nestjs/common';
import { ACESSO_MASTER } from './administradores-upp.compartilhado';
import { RevogarAcessoUpp } from './revogar-acesso-upp';

export { LIMITE_REVOGACOES_POR_HORA } from './revogar-acesso-upp';

/** Só MASTER revoga MASTER (P9). */
@Injectable()
export class RevogarMasterUseCase extends RevogarAcessoUpp {
  protected readonly acesso = ACESSO_MASTER;
  protected readonly limitarPorHora = true;
}
