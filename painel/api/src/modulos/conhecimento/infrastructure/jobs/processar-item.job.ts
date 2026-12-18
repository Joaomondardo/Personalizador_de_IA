import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleInit } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../../application/ports/conhecimento-repositorio.port';
import { ProcessarItemUseCase } from '../../application/use-cases/processar-item.use-case';
import { eventoItemStatus } from '../../domain/eventos/item-status';
import { JOB_PROCESSAR_ITEM } from '../../domain/tipos';

const MENSAGEM_ORFAO = 'O processamento foi interrompido. Reprocesse o item.';

/** Registra o handler da ingestão na fila e, na partida, resgata itens PROCESSANDO que ficaram sem job. */
@Injectable()
export class RegistroJobsConhecimento implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger('Conhecimento');

  constructor(
    @Inject(FilaApi) private readonly fila: FilaApi,
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly processar: ProcessarItemUseCase,
    private readonly eventos: EmissorEventos,
  ) {}

  onModuleInit(): void {
    this.fila.registrar(JOB_PROCESSAR_ITEM, (ctx, payload, job) => this.processar.executar(ctx, payload, job.tentativa));
  }

  async onApplicationBootstrap(): Promise<void> {
    try {
      const orfaos = await this.repositorio.marcarOrfaosComoErro(ContextoAcesso.sistema('conhecimento'), MENSAGEM_ORFAO);
      for (const o of orfaos) {
        this.eventos.emitir(eventoItemStatus({ tenantId: o.tenantId, baseId: o.baseId, itemId: o.itemId, status: 'ERRO', erro: MENSAGEM_ORFAO }));
      }
      if (orfaos.length) this.logger.warn(`${orfaos.length} item(ns) sem job pendente foram marcados com erro.`);
    } catch (erro) {
      this.logger.error('Não foi possível conferir itens órfãos na partida.', erro instanceof Error ? erro.stack : String(erro));
    }
  }
}
