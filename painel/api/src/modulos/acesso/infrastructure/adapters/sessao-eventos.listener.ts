import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVENTO_TENANT_ACESSO_ALTERADO } from '../../../empresas/domain/eventos/tenant-acesso-alterado';
import { ValidarSessaoService } from '../../application/use-cases/validar-sessao.service';

/** Mudança na liberação de uma empresa derruba na hora o cache de validação de sessões. */
@Injectable()
export class SessaoEventosListener {
  constructor(private readonly sessoes: ValidarSessaoService) {}

  @OnEvent(EVENTO_TENANT_ACESSO_ALTERADO)
  aoAlterarAcesso(): void {
    this.sessoes.invalidarTudo();
  }
}
