import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EquipeCanal } from '../../domain/canal';

/**
 * Equipes (destinos de transferência) de uma empresa. A origem é trocável: tabela local `equipes` hoje, Uppchannel
 * quando a integração existir (`EQUIPES_FONTE`). O resto do sistema só enxerga este port, via `CanaisApi`.
 */
export interface ListarEquipes {
  /** Equipes ativas da empresa do contexto. */
  listar(ctx: ContextoAcesso): Promise<EquipeCanal[]>;
  /** Equipe ativa da empresa do contexto; `null` se de outra empresa, inativa ou inexistente. */
  obter(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeCanal | null>;
}
export const LISTAR_EQUIPES = Symbol('LISTAR_EQUIPES');
