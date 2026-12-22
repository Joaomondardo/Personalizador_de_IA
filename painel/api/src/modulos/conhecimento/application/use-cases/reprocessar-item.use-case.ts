import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { ItemConhecimento } from '../../domain/tipos';
import { carregarBaseParaEscrita, exigirItemNaRevisaoAtual, MENSAGEM_ITEM_NAO_ENCONTRADO } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import { EnfileirarProcessamento } from './enfileirar-processamento';

/**
 * Reprocessa um item em ERRO. O conjunto de itens não muda, então NÃO cria revisão nem emite
 * `conhecimento.base_revisada` (os agentes não precisam retestar por isso).
 */
@Injectable()
export class ReprocessarItemUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, itemId: string): Promise<ItemConhecimento> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
      const item = await this.repositorio.obterItemParaProcessar(ctx, itemId, t);
      const refs = base.revisaoAtualId ? await this.repositorio.referenciasDaRevisao(ctx, base.revisaoAtualId, t) : [];
      if (item?.baseId === baseId) exigirItemNaRevisaoAtual({ itemId, itemLogicoId: item.itemLogicoId }, refs, 'OUTRA_ACAO');
      if (!item || item.baseId !== baseId || !refs.some((r) => r.itemId === itemId)) {
        throw new ErroNaoEncontrado(MENSAGEM_ITEM_NAO_ENCONTRADO, 'ITEM_NAO_ENCONTRADO');
      }
      if (item.status !== 'ERRO') throw new ErroConflito('Só é possível reprocessar itens com erro.', 'ITEM_SEM_ERRO');
      if (item.tipo === 'DOCUMENTO' && !item.conteudo) {
        throw new ErroConflito('O arquivo original não é mantido. Envie o documento novamente.', 'REENVIO_NECESSARIO');
      }
      if (!(await this.repositorio.transitarItem(ctx, itemId, 'ERRO', 'PROCESSANDO', null, t))) {
        throw new ErroConflito('Este item já está sendo processado.', 'ITEM_EM_PROCESSAMENTO');
      }
      const ultima = await this.repositorio.ultimaRevisao(ctx, baseId, t);
      const modelo = ultima?.modeloEmbedding ?? this.revisoes.modeloConfigurado();
      // Chave nova a cada tentativa: a idempotência não pode devolver o job antigo.
      await this.processamento.executar(ctx, t, item, { baseId, itemId, modelo }, `item:${itemId}:retry:${Date.now()}`);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.item_reprocessado', entidade: 'knowledge_item', entidadeId: itemId, resumo: `Item reprocessado na base ${base.nome}`, mudancas: { baseId } },
        t,
      );
      const { conteudo: _conteudo, tenantId: _tenantId, ...publico } = item;
      return { ...publico, status: 'PROCESSANDO', erro: null };
    });
  }
}
