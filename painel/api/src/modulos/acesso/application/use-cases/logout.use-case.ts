import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';

@Injectable()
export class LogoutUseCase {
  constructor(@Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi) {}

  /**
   * `ctx` é opcional: sem sessão válida o logout só limpa o cookie. Não há "derrubar todas as sessões":
   * a revogação coletiva é por conta (`POST /tenants/:id/sessions/revoke`).
   */
  async executar(ctx: ContextoAcesso | undefined): Promise<void> {
    if (!ctx?.usuarioId || !ctx.tenantId) return;
    await this.auditoria.registrar(ctx, { tipo: 'logout', entidade: 'tenant', entidadeId: ctx.tenantId, resumo: `${ctx.usuarioNome} saiu.` });
  }
}
