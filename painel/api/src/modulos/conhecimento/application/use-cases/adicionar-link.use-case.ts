import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { UrlBloqueada, validarUrl } from '../../domain/guarda-ssrf';
import { carregarBaseParaEscrita } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { exigirEscrita } from '../permissoes';
import { RevisaoService } from '../revisao.service';
import type { ResultadoItem } from './dto';
import { EnfileirarProcessamento } from './enfileirar-processamento';

@Injectable()
export class AdicionarLinkUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly transacao: Transacao,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx: ContextoAcesso, baseId: string, dados: { url: string; titulo?: string; cardId?: string | null }): Promise<ResultadoItem> {
    ctx.exigirTenant();
    exigirEscrita(ctx);
    // Checagem sintática já no cadastro (esquema, IP literal, localhost); o DNS é resolvido no job.
    let url: URL;
    try {
      url = validarUrl(dados.url);
    } catch (erro) {
      if (erro instanceof UrlBloqueada) throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'url', mensagem: erro.message }], 'LINK_INVALIDO');
      throw erro;
    }
    return this.transacao.executar(ctx, async (t) => {
      const base = await carregarBaseParaEscrita(this.repositorio, ctx, baseId, t);
      const item = await this.repositorio.inserirItem(
        ctx,
        { baseId, itemLogicoId: randomUUID(), tipo: 'LINK', titulo: dados.titulo?.trim() || url.hostname, origem: url.href, tamanhoBytes: 0, cardId: dados.cardId ?? null },
        t,
      );
      const revisao = await this.revisoes.criar(ctx, t, base, { tipo: 'ADICIONAR', item: { itemId: item.id, itemLogicoId: item.itemLogicoId } }, item.titulo);
      await this.processamento.executar(ctx, t, item, { baseId, itemId: item.id, modelo: revisao.modeloEmbedding }, `item:${item.id}`);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'conhecimento.item_adicionado', entidade: 'knowledge_item', entidadeId: item.id, resumo: `Link adicionado à base ${base.nome}`, mudancas: { baseId, tipo: 'LINK', revisao: revisao.numero } },
        t,
      );
      return { item, revisao: { id: revisao.id, numero: revisao.numero } };
    });
  }
}
