import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { MENSAGEM_BASE_NAO_ENCONTRADA } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { CopiarProdutosParaBaseUseCase } from '../use-cases/copiar-produtos-para-base.use-case';
import type { BaseDeProdutosApi, CopiaParaBase, ResultadoCopiaParaBase, SituacaoBaseDeProdutos, SituacaoRevisaoDeProdutos } from './base-de-produtos.api';

@Injectable()
export class BaseDeProdutosApiService implements BaseDeProdutosApi {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly copia: CopiarProdutosParaBaseUseCase,
  ) {}

  copiar(ctx: ContextoAcesso, copia: CopiaParaBase, t: TransacaoCtx): Promise<ResultadoCopiaParaBase> {
    return this.copia.executar(ctx, copia, t);
  }

  arquivar(ctx: ContextoAcesso, baseId: string, t: TransacaoCtx): Promise<void> {
    return this.copia.arquivar(ctx, baseId, t);
  }

  async situacao(ctx: ContextoAcesso, baseId: string, itemLogicoId: string, opcoes: { bloquear?: boolean } = {}, t?: TransacaoCtx): Promise<SituacaoBaseDeProdutos> {
    const base = await this.repositorio.obterBase(ctx, baseId, opcoes, t);
    const [revisao] = base?.revisaoAtualId ? await this.repositorio.revisoesPorIds(ctx, [base.revisaoAtualId], t) : [];
    if (!base || !revisao) throw new ErroNaoEncontrado(MENSAGEM_BASE_NAO_ENCONTRADA, 'BASE_NAO_ENCONTRADA');
    const refs = await this.repositorio.referenciasDaRevisao(ctx, revisao.id, t);
    const ref = refs.find((r) => r.itemLogicoId === itemLogicoId);
    const item = ref ? await this.repositorio.obterItemParaProcessar(ctx, ref.itemId, t) : null;
    return {
      arquivada: base.arquivadaEm !== null,
      revisaoAtual: { id: revisao.id, numero: revisao.numero },
      item: item ? { id: item.id, pronto: item.status === 'PRONTO', texto: item.conteudo.trim() } : null,
      outrosItens: refs.filter((r) => r.itemLogicoId !== itemLogicoId).length,
    };
  }

  async revisoes(ctx: ContextoAcesso, itemLogicoId: string, revisaoIds: string[], t?: TransacaoCtx): Promise<Map<string, SituacaoRevisaoDeProdutos>> {
    const saida = new Map<string, SituacaoRevisaoDeProdutos>();
    for (const r of await this.repositorio.revisoesPorIds(ctx, [...new Set(revisaoIds)], t)) {
      const itens = await this.repositorio.listarItensDaRevisao(ctx, r.id, t);
      saida.set(r.id, { numero: r.numero, itemPronto: itens.some((i) => i.itemLogicoId === itemLogicoId && i.status === 'PRONTO') });
    }
    return saida;
  }
}
