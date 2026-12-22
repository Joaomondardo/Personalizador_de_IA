import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { AMBIENTE, type Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import type { AtendimentosCanalApi, LeitorAtendimentos } from '../application/api/atendimentos-canal.api';
import { ObterCredenciaisCanalUseCase } from '../application/use-cases/obter-credenciais-canal.use-case';
import { LeitorAtendimentosSimulado } from './adapters/simulado/atendimentos-simulados.adapter';
import { LeitorAtendimentosUppchannel } from './adapters/uppchannel/atendimentos-uppchannel.adapter';
import { ClienteUppchannel } from './adapters/uppchannel/cliente-uppchannel';

/** Em MODO_DEMONSTRACAO nenhuma chamada externa acontece, como em `canal.factory.ts`. */
@Injectable()
export class AtendimentosCanalFactory implements AtendimentosCanalApi {
  constructor(
    private readonly credenciais: ObterCredenciaisCanalUseCase,
    private readonly cliente: ClienteUppchannel,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  async abrir(ctx: ContextoAcesso): Promise<LeitorAtendimentos | null> {
    const tenantId = ctx.exigirTenant();
    if (this.ambiente.MODO_DEMONSTRACAO) return new LeitorAtendimentosSimulado(tenantId);
    const cred = await this.credenciais.executar(ctx, tenantId);
    return cred.uppchannelToken ? new LeitorAtendimentosUppchannel(cred, this.cliente) : null;
  }
}
