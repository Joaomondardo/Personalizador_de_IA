import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import type { EventoDominio } from '../../../../compartilhado/domain/evento';
import { EVENTO_JOB_FALHOU } from '../../../fila/domain/eventos/job-falhou';
import { JOB_ENVIAR_MENSAGEM, sequenciaEnvioSchema } from '../../domain/envio-job';
import { eventoSequenciaInterrompida } from '../../domain/eventos/sequencia-interrompida';

/**
 * Escuta `fila.job_falhou` só para o caso que o handler não vê: a fila desistiu de um job de envio por lease expirado. Se era parte de
 * uma sequência com partes seguintes, emite `canais.sequencia_interrompida` (ids e contagens, nunca texto: o payload residual já vem
 * sem os campos sensíveis).
 */
@Injectable()
export class SequenciaJobFalhouListener {
  constructor(private readonly eventos: EmissorEventos) {}

  @OnEvent(EVENTO_JOB_FALHOU)
  aoFalharJob(evento: EventoDominio): void {
    const d = evento.dados as { tipo?: string; payloadResidual?: { sequencia?: unknown } };
    if (d.tipo !== JOB_ENVIAR_MENSAGEM || !evento.tenantId || !d.payloadResidual) return;
    const s = sequenciaEnvioSchema.safeParse(d.payloadResidual.sequencia);
    if (!s.success) return;
    // A parte do job pode ou não ter saído; as seguintes, com certeza, não.
    const seguintes = s.data.total - s.data.indice - 1;
    if (seguintes <= 0) return;
    this.eventos.emitir(eventoSequenciaInterrompida({ tenantId: evento.tenantId, agenteId: s.data.agenteId ?? null, indice: s.data.indice, total: s.data.total, naoEnviadas: seguintes }));
  }
}
