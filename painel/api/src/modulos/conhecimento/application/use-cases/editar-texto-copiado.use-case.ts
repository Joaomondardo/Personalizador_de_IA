import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { BaseConhecimento, ItemParaProcessar } from '../../domain/tipos';
import { carregarBaseParaEscrita, MENSAGEM_BASE_NAO_ENCONTRADA, MENSAGEM_ITEM_NAO_ENCONTRADO } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import { TravaProdutosNaBase } from '../trava-produtos-na-base';
import type { ResultadoItem } from './dto';
import { itemNaoEditavel } from './editar-item.use-case';
import { EnfileirarProcessamento } from './enfileirar-processamento';

/**
 * O texto de produtos copiado do cadastro (DEV-363, seção 5.5) é o único documento que se lê e se edita na base. Editar cria outro item
 * com o mesmo `itemLogicoId` e uma nova revisão; nenhum agente muda sozinho.
 */
@Injectable()
export class EditarTextoCopiadoUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly trava: TravaProdutosNaBase,
  ) {}

  obter(ctx: ContextoAcesso, baseId: string, itemId: string): Promise<{ texto: string }> {
    return this.transacao.executar(ctx, async (t) => {
      const base = await this.repositorio.obterBase(ctx, baseId, {}, t);
      if (!base) throw new ErroNaoEncontrado(MENSAGEM_BASE_NAO_ENCONTRADA, 'BASE_NAO_ENCONTRADA');
      return { texto: (await this.itemCopiado(ctx, base, itemId, t)).conteudo };
    });
  }

  executar(ctx: ContextoAcesso, baseId: string, itemId: string, texto: string): Promise<ResultadoItem> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
      const atual = await this.itemCopiado(ctx, base, itemId, t);
      await this.trava.exigirItemLivre(ctx, baseId, atual.itemLogicoId, t);
      const tamanhoBytes = Buffer.byteLength(texto, 'utf8');
      const novo = await this.repositorio.inserirItem(
        ctx,
        { baseId, itemLogicoId: atual.itemLogicoId, tipo: 'DOCUMENTO', titulo: atual.titulo, origem: atual.origem, tamanhoBytes, cardId: atual.cardId },
        t,
      );
      await this.repositorio.salvarConteudoExtraido(ctx, novo.id, texto, tamanhoBytes, t);
      const revisao = await this.revisoes.criar(ctx, t, base, { tipo: 'SUBSTITUIR', item: { itemId: novo.id, itemLogicoId: novo.itemLogicoId } }, novo.titulo);
      await this.processamento.executar(ctx, t, novo, { baseId, itemId: novo.id, modelo: revisao.modeloEmbedding }, `item:${novo.id}`);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.item_editado', entidade: 'knowledge_item', entidadeId: novo.id, resumo: `Produtos e serviços editados na base ${base.nome}`, mudancas: { baseId, anterior: itemId, revisao: revisao.numero } },
        t,
      );
      return { item: novo, revisao: { id: revisao.id, numero: revisao.numero } };
    });
  }

  /** O item, se está na revisão atual da base e é o copiado do cadastro. */
  private async itemCopiado(ctx: ContextoAcesso, base: BaseConhecimento, itemId: string, t: TransacaoCtx): Promise<ItemParaProcessar> {
    const refs = base.revisaoAtualId ? await this.repositorio.referenciasDaRevisao(ctx, base.revisaoAtualId, t) : [];
    const item = refs.some((r) => r.itemId === itemId) ? await this.repositorio.obterItemParaProcessar(ctx, itemId, t) : null;
    if (!item) throw new ErroNaoEncontrado(MENSAGEM_ITEM_NAO_ENCONTRADO, 'ITEM_NAO_ENCONTRADO');
    if (!(await this.trava.ehItemCopiado(ctx, base.id, item.itemLogicoId, t))) throw itemNaoEditavel();
    return item;
  }
}
