import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ValidarSessaoService } from './validar-sessao.service';

@Injectable()
export class RevogarSessoesUseCase {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly sessoes: ValidarSessaoService,
  ) {}

  /** Conta Upp encerra as sessões de uma empresa: `sessoes_validas_desde = agora`. */
  async executar(ctx: ContextoAcesso, tenantId: string): Promise<void> {
    // SEC-3: a checagem não depende só do guard. Encerrar sessões é de MASTER concedido (o guard ainda aceita UPP, que não nasce nesta rodada).
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    await this.empresas.revogarSessoes(ctx, tenantId);
    this.sessoes.invalidarConta(tenantId);
    await this.auditoria.registrar(ctx, { tipo: 'tenant.sessoes_encerradas', tenantId, entidade: 'tenant', entidadeId: tenantId, resumo: 'As sessões da empresa foram encerradas.' });
  }
}
