import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { EventoDominio } from '../../../../compartilhado/domain/evento';
import { EVENTO_BASE_REVISADA, type DadosBaseRevisada } from '../../../conhecimento/application/api/conhecimento.api';
import { ProcessarBaseRevisadaUseCase } from '../../application/use-cases/processar-base-revisada.use-case';

/** `conhecimento.base_revisada` chega depois do commit do módulo `conhecimento`. Falha aqui nunca volta para quem emitiu. */
@Injectable()
export class BaseRevisadaListener {
  private readonly logger = new Logger(BaseRevisadaListener.name);

  constructor(private readonly processar: ProcessarBaseRevisadaUseCase) {}

  @OnEvent(EVENTO_BASE_REVISADA, { async: true })
  async aoRevisarBase(evento: EventoDominio): Promise<void> {
    try {
      await this.processar.executar(evento.dados as unknown as DadosBaseRevisada);
    } catch (erro) {
      this.logger.error(`Falha ao sinalizar agentes da base ${String((evento.dados as { baseId?: unknown }).baseId)}`, erro instanceof Error ? erro.stack : String(erro));
    }
  }
}
