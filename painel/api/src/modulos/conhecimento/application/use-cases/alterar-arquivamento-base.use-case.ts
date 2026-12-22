import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { eventoBaseRevisada } from '../../domain/eventos/base-revisada';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { TravaProdutosNaBase } from '../trava-produtos-na-base';
import type { DetalheBase } from './dto';
import { ObterBaseUseCase } from './obter-base.use-case';

/**
 * Arquivar impede novos vínculos e preserva tudo (revisões, itens, trechos). Restaurar devolve a base ao
 * catálogo. Os dois emitem `conhecimento.base_revisada` depois do commit. Repetir a operação não faz nada.
 */
@Injectable()
export class AlterarArquivamentoBaseUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly eventos: EmissorEventos,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly obter: ObterBaseUseCase,
    private readonly trava?: TravaProdutosNaBase,
  ) {}

  arquivar(ctx: ContextoAcesso, baseId: string): Promise<DetalheBase> {
    return this.alterar(ctx, baseId, true);
  }

  restaurar(ctx: ContextoAcesso, baseId: string): Promise<DetalheBase> {
    return this.alterar(ctx, baseId, false);
  }

  private async alterar(ctx: ContextoAcesso, baseId: string, arquivar: boolean): Promise<DetalheBase> {
    const tenantId = ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await this.repositorio.obterBase(ctx, baseId, { bloquear: true }, t);
      if (!base) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
      if (arquivar === (base.arquivadaEm !== null)) return this.obter.executar(ctx, baseId, t);

      if (arquivar) await this.trava?.exigirBaseLivre(ctx, baseId, t);
      await this.repositorio.definirArquivamento(ctx, baseId, arquivar ? new Date() : null, t);
      const resumo = await this.repositorio.obterResumoBase(ctx, baseId, t);
      this.eventos.emitir(
        eventoBaseRevisada({
          tenantId,
          baseId,
          revisaoId: arquivar ? null : base.revisaoAtualId,
          numero: resumo?.numeroRevisao ?? null,
          motivo: arquivar ? 'BASE_ARQUIVADA' : 'BASE_RESTAURADA',
          arquivada: arquivar,
        }),
        t,
      );
      await this.auditoria.registrar(
        ctx,
        {
          tipo: arquivar ? 'conhecimento.base_arquivada' : 'conhecimento.base_restaurada',
          entidade: 'knowledge_base',
          entidadeId: baseId,
          resumo: `Base de conhecimento ${arquivar ? 'arquivada' : 'restaurada'}: ${base.nome}`,
        },
        t,
      );
      return this.obter.executar(ctx, baseId, t);
    });
  }
}
