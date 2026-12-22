import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';

/** Como um agente não arquivado usa a base: a revisão no rascunho e a da versão publicada vigente (`null` = sem a base ali). */
export interface UsoDaBasePeloAgente {
  agenteId: string;
  nome: string;
  status: string;
  versaoPublicadaId: string | null;
  revisaoNoRascunho: string | null;
  revisaoPublicada: string | null;
  /** O agente do catálogo tem o card pedido. Agente do catálogo indisponível conta como tendo: na dúvida, o corte não passa. */
  temCard: boolean;
}

export interface UsoDaBaseApi {
  /** Agentes não arquivados da empresa do contexto, por nome. Com `bloquear`, trava os agentes até o fim da transação. */
  porAgente(ctx: ContextoAcesso, consulta: { baseId: string; cardId: string; bloquear?: boolean }, t: TransacaoCtx): Promise<UsoDaBasePeloAgente[]>;
}

export const UsoDaBaseApi = Symbol('UsoDaBaseApi');
