import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { carregarBaseParaEscrita, exigirItemNaRevisaoAtual, MENSAGEM_ITEM_NAO_ENCONTRADO } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import { TravaProdutosNaBase } from '../trava-produtos-na-base';
import type { RevisaoCriada } from './dto';

/** Arquivo lógico: nova revisão sem o item. O item, os trechos e as revisões antigas continuam intactos. */
@Injectable()
export class ArquivarItemUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly trava?: TravaProdutosNaBase,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, itemId: string): Promise<{ itemId: string; revisao: RevisaoCriada }> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
      const item = await this.repositorio.obterItem(ctx, baseId, itemId, t);
      const refs = base.revisaoAtualId ? await this.repositorio.referenciasDaRevisao(ctx, base.revisaoAtualId, t) : [];
      if (item) exigirItemNaRevisaoAtual({ itemId, itemLogicoId: item.itemLogicoId }, refs, 'OUTRA_ACAO');
      const ref = refs.find((r) => r.itemId === itemId);
      if (!item || !ref) throw new ErroNaoEncontrado(MENSAGEM_ITEM_NAO_ENCONTRADO, 'ITEM_NAO_ENCONTRADO');
      await this.trava?.exigirItemLivre(ctx, baseId, ref.itemLogicoId, t);
      const revisao = await this.revisoes.criar(ctx, t, base, { tipo: 'REMOVER', itemLogicoId: ref.itemLogicoId }, item.titulo);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.item_arquivado', entidade: 'knowledge_item', entidadeId: itemId, resumo: `Item arquivado na base ${base.nome}`, mudancas: { baseId, tipo: item.tipo, revisao: revisao.numero } },
        t,
      );
      return { itemId, revisao: { id: revisao.id, numero: revisao.numero } };
    });
  }
}
