import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import type { AcessoAgentes } from '../use-cases/dto';

/**
 * Acesso da empresa ao Personalizador. Desde 18/12 (rodada 6) não há limite de agentes: o cliente escolhe no catálogo
 * quantos quiser (e duplica para ter dois do mesmo modelo). Continua valendo só a liberação do acesso pela Upp.
 */
@Injectable()
export class ControleAcesso {
  constructor(@Inject(EmpresasApi) private readonly empresas: EmpresasApi) {}

  async situacao(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<AcessoAgentes> {
    const acesso = await this.empresas.acesso(ctx, ctx.exigirTenant(), t);
    return { acessoHabilitado: acesso.acessoHabilitado };
  }

  /** Chamar dentro da transação que cria, duplica ou restaura um agente. */
  async exigir(ctx: ContextoAcesso, t: TransacaoCtx): Promise<void> {
    const { acessoHabilitado } = await this.situacao(ctx, t);
    if (!acessoHabilitado) {
      throw new ErroProibido('O acesso da sua empresa ao Personalizador ainda não foi liberado. Fale com a Upp.', 'ACESSO_NAO_HABILITADO');
    }
  }
}
