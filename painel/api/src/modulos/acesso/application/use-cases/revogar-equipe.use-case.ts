import { Injectable } from '@nestjs/common';
import { ACESSO_EQUIPE } from './administradores-upp.compartilhado';
import { RevogarAcessoUpp } from './revogar-acesso-upp';

/** Só MASTER tira o acesso de equipe (DEV-361, P13). */
@Injectable()
export class RevogarEquipeUseCase extends RevogarAcessoUpp {
  protected readonly acesso = ACESSO_EQUIPE;
  protected readonly limitarPorHora = false;
}
