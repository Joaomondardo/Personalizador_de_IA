import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { EventoDominio } from '../../../../compartilhado/domain/evento';
import { EVENTO_JOB_FALHOU } from '../../../fila/domain/eventos/job-falhou';
import { LimparJobFalhadoUseCase } from '../../application/use-cases/limpar-job-falhado.use-case';
import { JOB_PROCESSAR_ITEM } from '../../domain/tipos';

/** Escuta `fila.job_falhou`: item em ERRO e upload apagado quando o job de processamento morre. */
@Injectable()
export class JobFalhouListener {
  private readonly logger = new Logger('Conhecimento');

  constructor(private readonly limpar: LimparJobFalhadoUseCase) {}

  @OnEvent(EVENTO_JOB_FALHOU)
  async aoFalharJob(evento: EventoDominio): Promise<void> {
    if (evento.dados.tipo !== JOB_PROCESSAR_ITEM || !evento.tenantId || typeof evento.dados.jobId !== 'string') return;
    try {
      await this.limpar.executar(evento.tenantId, evento.dados.jobId);
    } catch {
      this.logger.error(`Não foi possível limpar o item do job ${evento.dados.jobId}.`);
    }
  }
}
