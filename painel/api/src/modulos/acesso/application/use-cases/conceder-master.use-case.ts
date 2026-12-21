import { Injectable } from '@nestjs/common';
import { ACESSO_MASTER } from './administradores-upp.compartilhado';
import { ConcederAcessoUpp } from './conceder-acesso-upp';

/** Só MASTER concede MASTER (P9). */
@Injectable()
export class ConcederMasterUseCase extends ConcederAcessoUpp {
  protected readonly acesso = ACESSO_MASTER;
}
