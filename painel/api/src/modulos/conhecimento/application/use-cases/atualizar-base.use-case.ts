import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import type { DetalheBase } from './dto';
import { ObterBaseUseCase } from './obter-base.use-case';

@Injectable()
export class AtualizarBaseUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterBaseUseCase,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, dados: { nome?: string; descricao?: string }): Promise<DetalheBase> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await this.repositorio.obterBase(ctx, baseId, {}, t);
      if (!base) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
      if (base.arquivadaEm) throw new ErroConflito('Esta base está arquivada. Restaure a base para editá-la.', 'BASE_ARQUIVADA');
      await this.repositorio.atualizarBase(ctx, baseId, dados, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.base_atualizada', entidade: 'knowledge_base', entidadeId: baseId, resumo: `Base de conhecimento editada: ${dados.nome ?? base.nome}` },
        t,
      );
      return this.obter.executar(ctx, baseId, t);
    });
  }
}
