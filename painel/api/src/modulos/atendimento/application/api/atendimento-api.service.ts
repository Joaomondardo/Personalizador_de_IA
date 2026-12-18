import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { RequisicaoBruta } from '../../../canais/application/api/canais.api';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { JOB_PROCESSAR_MENSAGEM, type ResultadoWebhook } from '../../domain/atendimento';
import { ReceberWebhookUseCase } from '../use-cases/receber-webhook.use-case';
import type { AtendimentoApi } from './atendimento.api';

@Injectable()
export class AtendimentoApiService implements AtendimentoApi {
  constructor(
    private readonly receber: ReceberWebhookUseCase,
    @Inject(FilaApi) private readonly fila: FilaApi,
  ) {}

  receberWebhook(ctx: ContextoAcesso, webhookId: string, req: RequisicaoBruta): Promise<ResultadoWebhook> {
    return this.receber.executar(ctx, webhookId, req);
  }

  telefoneDoContatoEmAtendimento(ctx: ContextoAcesso, filtro: { agenteId: string; conversaId: string }): Promise<string | null> {
    return this.fila.lerCampoDoJobEmExecucao(ctx, { tipo: JOB_PROCESSAR_MENSAGEM, ...filtro, caminho: ['contato', 'telefone'] });
  }

  contatoIdEmAtendimento(ctx: ContextoAcesso, filtro: { agenteId: string; conversaId: string }): Promise<string | null> {
    return this.fila.lerCampoDoJobEmExecucao(ctx, { tipo: JOB_PROCESSAR_MENSAGEM, ...filtro, caminho: ['contato', 'id'] });
  }
}
