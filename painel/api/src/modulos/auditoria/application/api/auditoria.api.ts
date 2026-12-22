import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EventoAuditoria, FiltroAuditoria, PaginaAuditoria } from '../../domain/auditoria';

export type { AlvoAuditoria, EventoAuditoria, FiltroAuditoria, PaginaAuditoria, RegistroAuditoria } from '../../domain/auditoria';

export interface AuditoriaApi {
  /**
   * Grava um evento de auditoria. Eventos de estado passam `t` para gravar na mesma transação
   * da mudança. `mudancas` é redigido (sem senha, token, chave, prompt, mensagem).
   */
  registrar(ctx: ContextoAcesso, evento: EventoAuditoria, t?: TransacaoCtx): Promise<void>;
  /** Só MASTER e UPP (escopo global). Mais recentes primeiro, paginado por cursor. */
  listar(ctx: ContextoAcesso, filtro: FiltroAuditoria, limite?: number, cursor?: string): Promise<PaginaAuditoria>;
}

export const AuditoriaApi = Symbol('AuditoriaApi');
