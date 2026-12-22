import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { carregarBaseParaEscrita, exigirItemNaRevisaoAtual, MENSAGEM_ITEM_NAO_ENCONTRADO } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import { TravaProdutosNaBase } from '../trava-produtos-na-base';
import type { ResultadoItem } from './dto';
import { EnfileirarProcessamento } from './enfileirar-processamento';

const ERRO_ITEM_NAO_EDITAVEL = 'Só é possível editar perguntas e respostas. Para um documento ou link, adicione o novo e arquive o antigo.';
export const itemNaoEditavel = () => new ErroAplicacao('ITEM_NAO_EDITAVEL', ERRO_ITEM_NAO_EDITAVEL, 400);

/** Editar um FAQ cria OUTRO item com o mesmo `itemLogicoId` e uma nova revisão; o item antigo fica nas revisões antigas. */
@Injectable()
export class EditarItemUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly trava?: TravaProdutosNaBase,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, itemId: string, dados: { pergunta: string; resposta: string; cardId?: string | null }): Promise<ResultadoItem> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
      const atual = await this.repositorio.obterItem(ctx, baseId, itemId, t);
      const refs = base.revisaoAtualId ? await this.repositorio.referenciasDaRevisao(ctx, base.revisaoAtualId, t) : [];
      if (atual) exigirItemNaRevisaoAtual({ itemId, itemLogicoId: atual.itemLogicoId }, refs, 'EDITAR');
      if (!atual || !refs.some((r) => r.itemId === itemId)) throw new ErroNaoEncontrado(MENSAGEM_ITEM_NAO_ENCONTRADO, 'ITEM_NAO_ENCONTRADO');
      await this.trava?.exigirItemLivre(ctx, baseId, atual.itemLogicoId, t);
      if (atual.tipo !== 'FAQ') throw itemNaoEditavel();
      const novo = await this.repositorio.inserirItem(
        ctx,
        {
          baseId,
          itemLogicoId: atual.itemLogicoId,
          tipo: 'FAQ',
          titulo: dados.pergunta,
          pergunta: dados.pergunta,
          resposta: dados.resposta,
          tamanhoBytes: Buffer.byteLength(dados.pergunta + dados.resposta, 'utf8'),
          // Sem `cardId` no corpo, a edição mantém o card do item.
          cardId: dados.cardId === undefined ? atual.cardId : dados.cardId,
        },
        t,
      );
      const revisao = await this.revisoes.criar(ctx, t, base, { tipo: 'SUBSTITUIR', item: { itemId: novo.id, itemLogicoId: novo.itemLogicoId } }, novo.titulo);
      await this.processamento.executar(ctx, t, novo, { baseId, itemId: novo.id, modelo: revisao.modeloEmbedding }, `item:${novo.id}`);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.item_editado', entidade: 'knowledge_item', entidadeId: novo.id, resumo: `FAQ editada na base ${base.nome}`, mudancas: { baseId, anterior: itemId, revisao: revisao.numero } },
        t,
      );
      return { item: novo, revisao: { id: revisao.id, numero: revisao.numero } };
    });
  }
}
