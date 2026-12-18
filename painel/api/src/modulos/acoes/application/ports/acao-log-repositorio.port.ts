import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { RegistroAcao } from '../../domain/acao';

export type NovoRegistroAcao = Omit<RegistroAcao, 'id' | 'criadoEm'>;

export interface ChaveAcao {
  tenantId: string;
  snapshotId: string;
  conversaId: string;
  acao: string;
  requestId: string;
}

export interface FiltroActionLogs {
  agenteId?: string;
  conversaId?: string;
}

export interface PaginaActionLogs {
  itens: RegistroAcao[];
  proximoCursor: string | null;
}

export interface AcaoLogRepositorio {
  /**
   * Só inserção: `action_logs` é imutável (trigger no banco). Para ações com efeito há índice único na chave de
   * idempotência: devolve `false` (nada gravado) se o registro com esta chave já existe, em vez de lançar.
   */
  inserir(ctx: ContextoAcesso, registro: NovoRegistroAcao, t?: TransacaoCtx): Promise<boolean>;
  /** Primeiro registro com a mesma chave de idempotência, se houver. */
  buscarPorChave(ctx: ContextoAcesso, chave: ChaveAcao, t?: TransacaoCtx): Promise<RegistroAcao | null>;
  /** Todos os registros de uma execução (mesmo `requestId`) na empresa, em ordem de criação. */
  listarPorRequestId(ctx: ContextoAcesso, tenantId: string, requestId: string, t?: TransacaoCtx): Promise<RegistroAcao[]>;
  listar(ctx: ContextoAcesso, tenantId: string, filtro: FiltroActionLogs, limite: number, cursor?: string): Promise<PaginaActionLogs>;
}

export const ACAO_LOG_REPOSITORIO = Symbol('AcaoLogRepositorio');
