import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import type { CredenciaisCanal } from '../../domain/canal';

@Injectable()
export class ObterCredenciaisCanalUseCase {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  /** Token UppChannel decifrado da empresa. Nunca devolver ao navegador nem registrar em log. */
  async executar(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisCanal> {
    const c = await this.empresas.obterCredenciais(ctx, tenantId, t);
    return { tenantId, uppchannelToken: c.uppchannelToken, uppchannelApiUrl: this.ambiente.UPPCHANNEL_API_URL };
  }
}
