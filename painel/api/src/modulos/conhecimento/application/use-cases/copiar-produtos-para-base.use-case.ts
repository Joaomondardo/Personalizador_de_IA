import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { eventoBaseRevisada } from '../../domain/eventos/base-revisada';
import type { BaseConhecimento } from '../../domain/tipos';
import { CARD_DOS_PRODUTOS, type CopiaParaBase, type ResultadoCopiaParaBase } from '../api/base-de-produtos.api';
import { MENSAGEM_BASE_NAO_ENCONTRADA } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { RevisaoService } from '../revisao.service';
import { EnfileirarProcessamento } from './enfileirar-processamento';

/** Nome inicial da base e título do item (textos aprovados pelo João em 21/12; o gestor pode renomear a base). */
const NOME = 'Produtos e serviços';

/**
 * Leva o texto do cadastro para a base da empresa (DEV-363, seção 4.3). Só a Upp: não usa `exigirEscrita`, que é a regra do cliente.
 * Quem chama abre a transação, com a trava da empresa, e decide se pode copiar.
 */
@Injectable()
export class CopiarProdutosParaBaseUseCase {
  constructor(
    @Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio,
    private readonly revisoes: RevisaoService,
    private readonly processamento: EnfileirarProcessamento,
    private readonly eventos: EmissorEventos,
  ) {}

  async executar(ctx: ContextoAcesso, { texto, hash, anterior }: CopiaParaBase, t: TransacaoCtx): Promise<ResultadoCopiaParaBase> {
    this.exigirUpp(ctx);
    const base = anterior ? await this.reabrir(ctx, anterior.baseId, t) : await this.repositorio.criarBase(ctx, { nome: NOME, descricao: '', tipo: 'MISTA' }, t);
    const itemLogicoId = anterior?.itemLogicoId ?? randomUUID();
    const acao = anterior ? 'atualizada' : 'criada';

    const refs = base.revisaoAtualId ? await this.repositorio.referenciasDaRevisao(ctx, base.revisaoAtualId, t) : [];
    const ref = refs.find((r) => r.itemLogicoId === itemLogicoId);
    const atual = ref ? await this.repositorio.obterItemParaProcessar(ctx, ref.itemId, t) : null;
    if (base.revisaoAtualId && atual && atual.status !== 'ERRO' && atual.conteudo.trim() === texto) {
      const [revisao] = await this.repositorio.revisoesPorIds(ctx, [base.revisaoAtualId], t);
      if (revisao) return { acao, baseId: base.id, itemLogicoId, revisaoId: revisao.id, numeroRevisao: revisao.numero };
    }

    const tamanhoBytes = Buffer.byteLength(texto, 'utf8');
    const item = await this.repositorio.inserirItem(
      ctx,
      { baseId: base.id, itemLogicoId, tipo: 'DOCUMENTO', titulo: NOME, origem: `copia-produtos:${hash.slice(0, 12)}`, tamanhoBytes, cardId: CARD_DOS_PRODUTOS },
      t,
    );
    // Com o texto já guardado, o processamento não procura arquivo.
    await this.repositorio.salvarConteudoExtraido(ctx, item.id, texto, tamanhoBytes, t);
    const revisao = await this.revisoes.criar(ctx, t, base, { tipo: ref ? 'SUBSTITUIR' : 'ADICIONAR', item: { itemId: item.id, itemLogicoId } }, NOME);
    await this.processamento.executar(ctx, t, item, { baseId: base.id, itemId: item.id, modelo: revisao.modeloEmbedding }, `item:${item.id}`);
    return { acao, baseId: base.id, itemLogicoId, revisaoId: revisao.id, numeroRevisao: revisao.numero };
  }

  async arquivar(ctx: ContextoAcesso, baseId: string, t: TransacaoCtx): Promise<void> {
    this.exigirUpp(ctx);
    const base = await this.travar(ctx, baseId, t);
    if (!base.arquivadaEm) await this.definirArquivamento(ctx, base, true, t);
  }

  private async reabrir(ctx: ContextoAcesso, baseId: string, t: TransacaoCtx): Promise<BaseConhecimento> {
    const base = await this.travar(ctx, baseId, t);
    if (base.arquivadaEm) await this.definirArquivamento(ctx, base, false, t);
    return { ...base, arquivadaEm: null };
  }

  private async travar(ctx: ContextoAcesso, baseId: string, t: TransacaoCtx): Promise<BaseConhecimento> {
    const base = await this.repositorio.obterBase(ctx, baseId, { bloquear: true }, t);
    if (!base) throw new ErroNaoEncontrado(MENSAGEM_BASE_NAO_ENCONTRADA, 'BASE_NAO_ENCONTRADA');
    return base;
  }

  private async definirArquivamento(ctx: ContextoAcesso, base: BaseConhecimento, arquivar: boolean, t: TransacaoCtx): Promise<void> {
    await this.repositorio.definirArquivamento(ctx, base.id, arquivar ? new Date() : null, t);
    const resumo = await this.repositorio.obterResumoBase(ctx, base.id, t);
    this.eventos.emitir(
      eventoBaseRevisada({
        tenantId: base.tenantId,
        baseId: base.id,
        revisaoId: arquivar ? null : base.revisaoAtualId,
        numero: resumo?.numeroRevisao ?? null,
        motivo: arquivar ? 'BASE_ARQUIVADA' : 'BASE_RESTAURADA',
        arquivada: arquivar,
      }),
      t,
    );
  }

  private exigirUpp(ctx: ContextoAcesso): void {
    if (!ctx.ehUpp) throw new ErroProibido();
  }
}
