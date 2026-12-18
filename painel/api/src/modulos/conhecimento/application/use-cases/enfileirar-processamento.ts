import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { eventoItemStatus } from '../../domain/eventos/item-status';
import { type ItemConhecimento, JOB_PROCESSAR_ITEM, PRIORIDADE_INGESTAO } from '../../domain/tipos';

/** Payload do job `conhecimento.processar_item`. Só ids e o nome gerado do arquivo temporário. */
export interface PayloadProcessarItem {
  baseId: string;
  itemId: string;
  modelo: string;
  arquivo?: string;
}

/**
 * Enfileira a ingestão NA TRANSAÇÃO que criou (ou reabriu) o item: item PROCESSANDO e job nascem juntos
 * ou nenhum dos dois existe, então nunca sobra item órfão. Avisa o navegador do estado inicial.
 */
@Injectable()
export class EnfileirarProcessamento {
  constructor(
    @Inject(FilaApi) private readonly fila: FilaApi,
    private readonly eventos: EmissorEventos,
  ) {}

  async executar(ctx: ContextoAcesso, t: TransacaoCtx, item: ItemConhecimento, payload: PayloadProcessarItem, chaveIdempotencia: string): Promise<void> {
    await this.fila.enfileirar(
      ctx,
      { tipo: JOB_PROCESSAR_ITEM, payload: { ...payload }, prioridade: PRIORIDADE_INGESTAO, chaveIdempotencia },
      t,
    );
    this.eventos.emitir(eventoItemStatus({ tenantId: ctx.exigirTenant(), baseId: item.baseId, itemId: item.id, status: 'PROCESSANDO', erro: null }), t);
  }
}
