import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { CanaisApi } from '../../../canais/application/api/canais.api';

export interface EnvioSimuladoVisivel {
  conversaId: string;
  tipo: 'mensagem' | 'transferencia' | 'conclusao';
  texto: string;
  equipeUppChannelId: string | null;
  em: string;
}

/** Só em MODO_DEMONSTRACAO: o que o canal simulado "enviou" para a empresa da conta. Fora dele, 404. */
@Injectable()
export class ListarEnviosSimuladosUseCase {
  constructor(
    @Inject(CanaisApi) private readonly canais: CanaisApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  executar(ctx: ContextoAcesso): { itens: EnvioSimuladoVisivel[] } {
    if (!this.ambiente.MODO_DEMONSTRACAO) throw new ErroNaoEncontrado();
    const ctxTenant = ctx.paraTenant(ctx.exigirTenant());
    return {
      itens: this.canais.enviosSimulados(ctxTenant).map((r) => ({
        conversaId: r.conversaId,
        tipo: r.tipo,
        texto: r.texto,
        equipeUppChannelId: r.equipeUppChannelId,
        em: r.em.toISOString(),
      })),
    };
  }
}
