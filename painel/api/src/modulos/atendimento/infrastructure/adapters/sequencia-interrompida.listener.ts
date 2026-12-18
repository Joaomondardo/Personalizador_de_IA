import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EventoDominio } from '../../../../compartilhado/domain/evento';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EVENTO_SEQUENCIA_INTERROMPIDA } from '../../../canais/domain/eventos/sequencia-interrompida';

/** Escuta `canais.sequencia_interrompida` e audita `atendimento.sequencia_interrompida`: só ids e contagens, nunca texto. */
@Injectable()
export class SequenciaInterrompidaListener {
  private readonly logger = new Logger('Atendimento');

  constructor(@Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi) {}

  @OnEvent(EVENTO_SEQUENCIA_INTERROMPIDA)
  async aoInterromper(evento: EventoDominio): Promise<void> {
    const d = evento.dados as { agenteId?: string | null; indice?: number; total?: number; naoEnviadas?: number };
    if (!evento.tenantId) return;
    try {
      await this.auditoria.registrar(ContextoAcesso.sistema('atendimento').paraTenant(evento.tenantId), {
        tipo: 'atendimento.sequencia_interrompida',
        entidade: 'agent',
        entidadeId: d.agenteId ?? '',
        resumo: 'Uma mensagem da sequência falhou de vez; as seguintes não foram enviadas.',
        mudancas: { agenteId: d.agenteId ?? null, indice: d.indice ?? null, total: d.total ?? null, naoEnviadas: d.naoEnviadas ?? null },
      });
    } catch {
      this.logger.error('Não foi possível gravar a auditoria da sequência interrompida.');
    }
  }
}
