import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import { ehPapelGestor } from '../../../../compartilhado/domain/papeis';
import { ACAO_LOG_REPOSITORIO, type AcaoLogRepositorio, type FiltroActionLogs, type PaginaActionLogs } from '../ports/acao-log-repositorio.port';

export const LIMITE_PADRAO = 50;
export const LIMITE_MAXIMO = 200;

@Injectable()
export class ListarActionLogsUseCase {
  constructor(@Inject(ACAO_LOG_REPOSITORIO) private readonly repositorio: AcaoLogRepositorio) {}

  /** Histórico de ações da empresa da conta (só a conta cliente; a Upp recebe 403). */
  async executar(ctx: ContextoAcesso, filtro: FiltroActionLogs, limite?: number, cursor?: string): Promise<PaginaActionLogs> {
    if (!ehPapelGestor(ctx.papel)) throw new ErroProibido();
    const tenantId = ctx.exigirTenant();
    const lim = Math.min(Math.max(limite ?? LIMITE_PADRAO, 1), LIMITE_MAXIMO);
    return this.repositorio.listar(ctx, tenantId, filtro, lim, cursor);
  }
}
