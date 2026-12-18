import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { TipoBase } from '../../domain/tipos';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import type { DetalheBase } from './dto';
import { ObterBaseUseCase } from './obter-base.use-case';

@Injectable()
export class CriarBaseUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterBaseUseCase,
  ) {}

  async executar(ctx: ContextoAcesso, dados: { nome: string; descricao: string; tipo: TipoBase }): Promise<DetalheBase> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await this.repositorio.criarBase(ctx, dados, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.base_criada', entidade: 'knowledge_base', entidadeId: base.id, resumo: `Base de conhecimento criada: ${base.nome}`, mudancas: { tipo: base.tipo } },
        t,
      );
      return this.obter.executar(ctx, base.id, t);
    });
  }
}
