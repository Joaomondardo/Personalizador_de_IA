import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { carregarBaseParaEscrita } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import type { ResultadoItem } from './dto';
import { EnfileirarProcessamento } from './enfileirar-processamento';

@Injectable()
export class AdicionarFaqUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, dados: { pergunta: string; resposta: string; cardId?: string | null }): Promise<ResultadoItem> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    return this.transacao.executar(ctx, async (t) => {
      const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
      const item = await this.repositorio.inserirItem(
        ctx,
        {
          baseId,
          itemLogicoId: randomUUID(),
          tipo: 'FAQ',
          titulo: dados.pergunta,
          pergunta: dados.pergunta,
          resposta: dados.resposta,
          tamanhoBytes: Buffer.byteLength(dados.pergunta + dados.resposta, 'utf8'),
          cardId: dados.cardId ?? null,
        },
        t,
      );
      const revisao = await this.revisoes.criar(ctx, t, base, { tipo: 'ADICIONAR', item: { itemId: item.id, itemLogicoId: item.itemLogicoId } }, item.titulo);
      await this.processamento.executar(ctx, t, item, { baseId, itemId: item.id, modelo: revisao.modeloEmbedding }, `item:${item.id}`);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.item_adicionado', entidade: 'knowledge_item', entidadeId: item.id, resumo: `FAQ adicionada à base ${base.nome}`, mudancas: { baseId, tipo: 'FAQ', revisao: revisao.numero } },
        t,
      );
      return { item, revisao: { id: revisao.id, numero: revisao.numero } };
    });
  }
}
