import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { PerfilCompleto } from '../../domain/perfil';
import {
  type DisponibilidadePerfil,
  PERFIS_REPOSITORIO,
  type PerfisRepositorio,
} from '../ports/perfis-repositorio.port';

@Injectable()
export class DefinirEmpresasDoPerfilUseCase {
  constructor(
    @Inject(PERFIS_REPOSITORIO) private readonly repositorio: PerfisRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
  ) {}

  /**
   * `todasEmpresas` liga ou desliga a liberação geral; `tenantIds` substitui a lista de empresas
   * liberadas individualmente. A lista é gravada mesmo com `todasEmpresas = true` (fica guardada, sem efeito).
   */
  executar(ctx: ContextoAcesso, id: string, disponibilidade: DisponibilidadePerfil): Promise<PerfilCompleto> {
    const tenantIds = [...new Set(disponibilidade.tenantIds)];
    return this.transacao.executar(ctx, async (t) => {
      const perfil = await this.repositorio.definirDisponibilidade(ctx, id, { todasEmpresas: disponibilidade.todasEmpresas, tenantIds }, t);
      if (!perfil) throw new ErroNaoEncontrado('Perfil não encontrado.', 'PERFIL_NAO_ENCONTRADO');
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'perfil.empresas_atualizadas',
          entidade: 'agent_profile',
          entidadeId: id,
          resumo: `Disponibilidade do perfil "${perfil.nome}" atualizada: ${perfil.todasEmpresas ? 'liberado para todas as empresas' : tenantIds.length === 1 ? 'liberado para 1 empresa' : `liberado para ${tenantIds.length} empresas`}.`,
          mudancas: { todasEmpresas: perfil.todasEmpresas, quantidadeEmpresas: tenantIds.length, tenantIds },
          tenantId: null,
        },
        t,
      );
      return perfil;
    });
  }
}
