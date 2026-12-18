import type { EventoDominio } from './evento';
import type { TransacaoCtx } from './transacao';

/** Porta de emissão de eventos de domínio (implementada por `EventBus`, na infraestrutura). */
export abstract class EmissorEventos {
  /** Com `t`, o evento só sai depois do commit; sem `t`, sai imediatamente. */
  abstract emitir(evento: EventoDominio, t?: TransacaoCtx): void;
}
