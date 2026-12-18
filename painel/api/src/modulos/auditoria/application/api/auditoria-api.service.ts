import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EventoAuditoria, FiltroAuditoria, PaginaAuditoria } from '../../domain/auditoria';
import { ListarAuditoriaUseCase } from '../use-cases/listar-auditoria.use-case';
import { RegistrarAuditoriaUseCase } from '../use-cases/registrar-auditoria.use-case';
import type { AuditoriaApi } from './auditoria.api';

@Injectable()
export class AuditoriaApiService implements AuditoriaApi {
  constructor(
    private readonly registrarUseCase: RegistrarAuditoriaUseCase,
    private readonly listarUseCase: ListarAuditoriaUseCase,
  ) {}

  registrar(ctx: ContextoAcesso, evento: EventoAuditoria, t?: TransacaoCtx): Promise<void> {
    return this.registrarUseCase.executar(ctx, evento, t);
  }

  listar(ctx: ContextoAcesso, filtro: FiltroAuditoria, limite?: number, cursor?: string): Promise<PaginaAuditoria> {
    return this.listarUseCase.executar(ctx, filtro, limite, cursor);
  }
}
