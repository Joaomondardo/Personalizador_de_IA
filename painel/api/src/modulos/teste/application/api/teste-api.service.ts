import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EntradaTeste, EstadoTeste, ResultadoMensagemTeste, SessaoTeste } from '../../domain/teste';
import { EnviarMensagemTesteUseCase } from '../use-cases/enviar-mensagem-teste.use-case';
import { ObterEstadoTesteUseCase } from '../use-cases/obter-estado-teste.use-case';
import { ReiniciarTesteUseCase } from '../use-cases/reiniciar-teste.use-case';
import type { TesteApi } from './teste.api';

@Injectable()
export class TesteApiService implements TesteApi {
  constructor(
    private readonly obter: ObterEstadoTesteUseCase,
    private readonly enviar: EnviarMensagemTesteUseCase,
    private readonly reiniciarTeste: ReiniciarTesteUseCase,
  ) {}

  obterEstado(ctx: ContextoAcesso, agenteId: string): Promise<EstadoTeste> {
    return this.obter.executar(ctx, agenteId);
  }
  enviarMensagem(ctx: ContextoAcesso, agenteId: string, entrada: EntradaTeste): Promise<ResultadoMensagemTeste> {
    return this.enviar.executar(ctx, agenteId, entrada);
  }
  reiniciar(ctx: ContextoAcesso, agenteId: string): Promise<SessaoTeste> {
    return this.reiniciarTeste.executar(ctx, agenteId);
  }
}
