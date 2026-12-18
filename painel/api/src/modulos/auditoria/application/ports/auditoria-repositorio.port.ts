import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EventoAuditoria, FiltroAuditoria, PaginaAuditoria } from '../../domain/auditoria';

/** Só inserção e leitura: não existe método de alteração nem de remoção (seção 7, camada 1). */
export interface AuditoriaRepositorio {
  inserir(ctx: ContextoAcesso, evento: EventoAuditoria, t?: TransacaoCtx): Promise<void>;
  listar(ctx: ContextoAcesso, filtro: FiltroAuditoria, limite: number, cursor?: string): Promise<PaginaAuditoria>;
}

export const AUDITORIA_REPOSITORIO = Symbol('AuditoriaRepositorio');
