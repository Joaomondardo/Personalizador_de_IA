import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { ProcessarMensagemUseCase } from '../../application/use-cases/processar-mensagem.use-case';
import { ResponderMensagemUseCase } from '../../application/use-cases/responder-mensagem.use-case';
import { JOB_MARCADOR_EXECUCAO, JOB_PROCESSAR_MENSAGEM, JOB_RESPONDER_MENSAGEM } from '../../domain/atendimento';

@Injectable()
export class RegistroJobsAtendimento implements OnModuleInit {
  constructor(
    @Inject(FilaApi) private readonly fila: FilaApi,
    private readonly processar: ProcessarMensagemUseCase,
    private readonly responder: ResponderMensagemUseCase,
  ) {}

  onModuleInit(): void {
    // O handler de processar chama o use case de forma síncrona: a trava por conversa é adquirida antes de qualquer await.
    this.fila.registrar(JOB_PROCESSAR_MENSAGEM, (ctx, payload, job) => this.processar.executar(ctx, payload, job));
    this.fila.registrar(JOB_RESPONDER_MENSAGEM, (ctx, payload) => this.responder.executar(ctx, payload));
    // Marcador de "motor já chamado": a linha em `jobs` é o estado; o handler não faz nada.
    this.fila.registrar(JOB_MARCADOR_EXECUCAO, async () => undefined);
  }
}
