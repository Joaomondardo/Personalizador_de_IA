import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroProibido } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { avaliarVaga } from '../../domain/limite-agentes';
import { AGENTES_REPOSITORIO, type AgentesRepositorio } from '../ports/agentes-repositorio.port';
import type { VagasAgentes } from '../use-cases/dto';

/** Limite de agentes da empresa (spec 2.3). A contagem e a escrita seguem na mesma transação, sob o lock do tenant. */
@Injectable()
export class ControleVagas {
  constructor(
    @Inject(AGENTES_REPOSITORIO) private readonly repositorio: AgentesRepositorio,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
  ) {}

  async situacao(ctx: ContextoAcesso, t?: TransacaoCtx): Promise<VagasAgentes> {
    const tenantId = ctx.exigirTenant();
    const [vagas, usados] = await Promise.all([this.empresas.vagas(ctx, tenantId, t), this.repositorio.contarNaoArquivados(ctx, t)]);
    return {
      limite: vagas.limiteAgentes,
      usados,
      disponiveis: Math.max(0, vagas.limiteAgentes - usados),
      acessoHabilitado: vagas.acessoHabilitado,
    };
  }

  /** Trava o tenant e confere a vaga. Chamar como primeira coisa da transação que cria, duplica ou restaura. */
  async reservar(ctx: ContextoAcesso, t: TransacaoCtx): Promise<void> {
    await this.repositorio.bloquearLimite(ctx, t);
    const v = await this.situacao(ctx, t);
    const r = avaliarVaga({ acessoHabilitado: v.acessoHabilitado, limite: v.limite, usados: v.usados });
    if (r.ok) return;
    if (r.motivo === 'ACESSO_NAO_HABILITADO') {
      throw new ErroProibido('O acesso da sua empresa ao Personalizador ainda não foi liberado. Fale com a Upp.', 'ACESSO_NAO_HABILITADO');
    }
    throw new ErroConflito(
      `Sua empresa já usa ${v.usados} de ${v.limite} agentes. Arquive um agente ou peça à Upp para ampliar o limite.`,
      'LIMITE_ATINGIDO',
    );
  }
}
