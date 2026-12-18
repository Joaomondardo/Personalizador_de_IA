import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';
import { validarLimiteAgentes } from '../../domain/services/regras-empresa';

@Injectable()
export class AlterarLimiteUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  /**
   * Só o MASTER define o limite. Reduzir abaixo da quantidade existente não apaga nada:
   * quem bloqueia novas criações é o módulo `agentes`, que conta e compara com este limite.
   */
  async executar(ctx: ContextoAcesso, tenantId: string, limiteAgentes: number): Promise<EmpresaDetalhada> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido('Só o master altera o limite de agentes.');
    validarLimiteAgentes(limiteAgentes);
    return this.transacao.executar(ctx, async (t) => {
      const antes = await this.repositorio.buscarPorId(ctx, tenantId, t);
      if (!antes) throw new ErroNaoEncontrado('Empresa não encontrada.');
      const depois = await this.repositorio.atualizar(ctx, tenantId, { limiteAgentes }, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'tenant.limite_alterado',
          tenantId,
          entidade: 'tenant',
          entidadeId: tenantId,
          resumo: `Limite de agentes de ${depois.nome} alterado de ${antes.limiteAgentes} para ${limiteAgentes}.`,
          mudancas: { antes: { limiteAgentes: antes.limiteAgentes }, depois: { limiteAgentes } },
        },
        t,
      );
      return depois;
    });
  }
}
