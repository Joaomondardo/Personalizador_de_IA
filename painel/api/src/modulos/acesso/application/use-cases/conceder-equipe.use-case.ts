import { Injectable } from '@nestjs/common';
import { ACESSO_EQUIPE } from './administradores-upp.compartilhado';
import { ConcederAcessoUpp } from './conceder-acesso-upp';

/** Só MASTER dá o acesso de equipe (DEV-361, P13). */
@Injectable()
export class ConcederEquipeUseCase extends ConcederAcessoUpp {
  protected readonly acesso = ACESSO_EQUIPE;
}
