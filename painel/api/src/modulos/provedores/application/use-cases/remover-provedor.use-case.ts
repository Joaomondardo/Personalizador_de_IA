import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ehPapelGestor } from '../../../../compartilhado/domain/papeis';
import { ErroConflito, ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { ProvedorAdmin } from '../../domain/provedor';
import { paraProvedorAdmin } from '../../domain/services/visoes-provedor';
import { RegistroConsultaUsoProvedor } from '../ports/consulta-uso-provedor.port';
import { PROVEDORES_REPOSITORIO, type ProvedoresRepositorio } from '../ports/provedores-repositorio.port';

@Injectable()
export class RemoverProvedorUseCase {
  constructor(
    @Inject(PROVEDORES_REPOSITORIO) private readonly repositorio: ProvedoresRepositorio,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly transacao: Transacao,
    private readonly consultaUso: RegistroConsultaUsoProvedor,
  ) {}

  /**
   * Não há hard delete (docs/architecture.md, seção 5): "remover" desativa o provedor e apaga a
   * credencial cifrada. Só é permitido quando o módulo `agentes` informa que não está em uso.
   */
  executar(ctx: ContextoAcesso, id: string): Promise<ProvedorAdmin> {
    // SEC-3: o catálogo global é de MASTER concedido; a checagem não depende só do guard da rota.
    if (ctx.escopo === 'global' && ctx.papel !== 'MASTER') throw new ErroProibido();
    // Em escopo de tenant só a conta cliente gestora escreve; `UPP_SEM_ACESSO` também tem escopo de tenant e não passa.
    if (ctx.escopo === 'tenant' && !ehPapelGestor(ctx.papel)) throw new ErroProibido();
    return this.transacao.executar(ctx, async (t) => {
      const atual = await this.repositorio.obter(ctx, id, t);
      if (!atual) throw new ErroNaoEncontrado('Provedor não encontrado.', 'PROVEDOR_NAO_ENCONTRADO');

      if (ctx.escopo === 'tenant' && atual.tenantId !== ctx.tenantId) {
        throw new ErroProibido('Este provedor é da Upp e não pode ser removido pela empresa.', 'PROVEDOR_DA_UPP');
      }
      const consulta = this.consultaUso.obter();
      if (!consulta.implementada) {
        throw new ErroConflito('Remoção indisponível até o módulo de agentes informar o uso do provedor.', 'REMOCAO_INDISPONIVEL');
      }
      if (await consulta.emUso(ctx, id)) {
        throw new ErroConflito('Este provedor está em uso por agentes. Desvincule os agentes antes de remover.', 'PROVEDOR_EM_USO');
      }

      const removido = await this.repositorio.atualizar(ctx, id, { ativo: false, credencialCifrada: null, credencialFinal: null }, t);
      if (!removido) throw new ErroNaoEncontrado('Provedor não encontrado.', 'PROVEDOR_NAO_ENCONTRADO');
      await this.auditoria.registrar(
        ctx,
        {
          tipo: 'provedor.removido',
          entidade: 'provider',
          entidadeId: id,
          resumo: `Provedor "${removido.nome}" removido (desativado, sem credencial).`,
          mudancas: { ativo: false, credencialApagada: atual.credencialCifrada !== null },
          tenantId: ctx.escopo === 'tenant' ? ctx.tenantId : null,
        },
        t,
      );
      return paraProvedorAdmin(removido);
    });
  }
}
