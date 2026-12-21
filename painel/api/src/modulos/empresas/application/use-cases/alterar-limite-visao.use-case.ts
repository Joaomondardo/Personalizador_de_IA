import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';

@Injectable()
export class AlterarLimiteVisaoUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  /** Só o MASTER muda quantas páginas a IA pode ler por dia para uma empresa. Zero desliga a leitura (João, 21/12/2026). */
  async executar(ctx: ContextoAcesso, tenantId: string, limitePaginasVisao: number): Promise<EmpresaDetalhada> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido('Só o master altera o limite de leitura de imagens.');
    return this.transacao.executar(ctx, async (t) => {
      const antes = await this.repositorio.buscarPorId(ctx, tenantId, t);
      if (!antes) throw new ErroNaoEncontrado('Empresa não encontrada.');
      const depois = await this.repositorio.atualizar(ctx, tenantId, { limitePaginasVisao }, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'tenant.limite_visao_alterado',
          tenantId,
          entidade: 'tenant',
          entidadeId: tenantId,
          resumo: `Limite de leitura de imagens alterado para ${limitePaginasVisao} páginas por dia`,
          mudancas: { antes: { limitePaginasVisao: antes.limitePaginasVisao }, depois: { limitePaginasVisao } },
        },
        t,
      );
      return depois;
    });
  }
}
