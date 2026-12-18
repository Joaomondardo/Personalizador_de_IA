import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EventoAuditoria } from '../../domain/auditoria';
import { AUDITORIA_REPOSITORIO, type AuditoriaRepositorio } from '../ports/auditoria-repositorio.port';

@Injectable()
export class RegistrarAuditoriaUseCase {
  constructor(@Inject(AUDITORIA_REPOSITORIO) private readonly repositorio: AuditoriaRepositorio) {}

  executar(ctx: ContextoAcesso, evento: EventoAuditoria, t?: TransacaoCtx): Promise<void> {
    return this.repositorio.inserir(ctx, evento, t);
  }
}
