import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { EnviarMensagemUseCase } from '../../application/use-cases/enviar-mensagem.use-case';
import { JOB_ENVIAR_MENSAGEM } from '../../domain/envio-job';

/** Registra o handler do envio na fila. O handler reentra em escopo de tenant do job. */
@Injectable()
export class RegistroJobsCanais implements OnModuleInit {
  constructor(
    @Inject(FilaApi) private readonly fila: FilaApi,
    private readonly enviar: EnviarMensagemUseCase,
  ) {}

  onModuleInit(): void {
    this.fila.registrar(JOB_ENVIAR_MENSAGEM, (ctx, payload, job) => this.enviar.executar(ctx, payload, job));
  }
}
