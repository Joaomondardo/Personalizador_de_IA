import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { EmpresaDetalhada } from '../../domain/empresa';
import { eventoTenantAcessoAlterado } from '../../domain/eventos/tenant-acesso-alterado';
import { EMPRESA_REPOSITORIO, type EmpresaRepositorio } from '../../domain/repositories/empresa-repositorio';
import { validarAlteracaoAcesso } from '../../domain/services/regras-empresa';

@Injectable()
export class AlterarAcessoUseCase {
  constructor(
    @Inject(EMPRESA_REPOSITORIO) private readonly repositorio: EmpresaRepositorio,
    private readonly transacao: Transacao,
    private readonly eventos: EmissorEventos,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  /** Só o MASTER habilita ou desabilita o Personalizador de uma empresa (spec 2.1). */
  async executar(ctx: ContextoAcesso, tenantId: string, acessoHabilitado: boolean): Promise<EmpresaDetalhada> {
    if (ctx.papel !== 'MASTER') throw new ErroProibido('Só o master altera a liberação de acesso.');
    return this.transacao.executar(ctx, async (t) => {
      const antes = await this.repositorio.buscarPorId(ctx, tenantId, t);
      if (!antes) throw new ErroNaoEncontrado('Empresa não encontrada.');
      validarAlteracaoAcesso(antes, acessoHabilitado);
      const depois = await this.repositorio.atualizar(ctx, tenantId, { acessoHabilitado }, t);
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'tenant.acesso_alterado',
          tenantId,
          entidade: 'tenant',
          entidadeId: tenantId,
          resumo: `Acesso de ${depois.nome} ${acessoHabilitado ? 'habilitado' : 'desabilitado'}.`,
          mudancas: { antes: { acessoHabilitado: antes.acessoHabilitado }, depois: { acessoHabilitado } },
        },
        t,
      );
      this.eventos.emitir(eventoTenantAcessoAlterado(tenantId, acessoHabilitado), t);
      return depois;
    });
  }
}
