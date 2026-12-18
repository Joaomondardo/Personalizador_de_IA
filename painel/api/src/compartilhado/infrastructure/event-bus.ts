import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EmissorEventos } from '../domain/emissor-eventos';
import type { EventoDominio } from '../domain/evento';
import type { TransacaoCtx } from '../domain/transacao';
import { internaDe } from './transacao-interna';

/**
 * Barramento de eventos em processo, sobre @nestjs/event-emitter.
 * Com mais de um processo, trocar por LISTEN/NOTIFY sem mudar os módulos (arquitetura, seção 8).
 */
@Injectable()
export class EventBus extends EmissorEventos {
  constructor(private readonly emissor: EventEmitter2) {
    super();
  }

  override emitir(evento: EventoDominio, t?: TransacaoCtx): void {
    const emitir = () => {
      this.emissor.emit(evento.nome, evento);
    };
    if (t) internaDe(t).agendarAposCommit(emitir);
    else emitir();
  }
}
