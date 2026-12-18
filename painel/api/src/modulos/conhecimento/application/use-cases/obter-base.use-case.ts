import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import type { DetalheBase } from './dto';

@Injectable()
export class ObterBaseUseCase {
  constructor(@Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio) {}

  async executar(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<DetalheBase> {
    ctx.exigirTenant();
    const resumo = await this.repositorio.obterResumoBase(ctx, baseId, t);
    if (!resumo) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
    const itens = resumo.revisaoAtualId ? await this.repositorio.listarItensDaRevisao(ctx, resumo.revisaoAtualId, t) : [];
    return { ...resumo, itens };
  }
}
