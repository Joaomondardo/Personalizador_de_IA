import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { ErroNaoEncontrado, ErroProibido } from '../../../../compartilhado/domain/erros';
import type { Papel } from '../../../../compartilhado/domain/papeis';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { eventoBaseRevisada } from '../../domain/eventos/base-revisada';
import type { BaseConhecimento } from '../../domain/tipos';
import { CARD_DOS_PRODUTOS, type CopiaParaBase, type ResultadoCopiaParaBase } from '../api/base-de-produtos.api';
import { MENSAGEM_BASE_NAO_ENCONTRADA } from '../base-para-escrita';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';
import { RevisaoService } from '../revisao.service';
import { EnfileirarProcessamento } from './enfileirar-processamento';

/** Nome inicial da base e título do item (PROPOSTA; o gestor pode renomear a base). */
const NOME = 'Produtos e serviços';
/** O que o cliente lê como autor da revisão criada pela cópia. O nome da pessoa fica só na auditoria e na linha da tabela. */
const AUTOR_PARA_O_CLIENTE = 'Equipe Upp';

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
    const revisao = await this.revisoes.criar(this.comoEquipeUpp(ctx), t, base, { tipo: ref ? 'SUBSTITUIR' : 'ADICIONAR', item: { itemId: item.id, itemLogicoId } }, NOME);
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

  /** Mesmo usuário, com o nome que o cliente pode ler. Usado só para gravar o autor da revisão. */
  private comoEquipeUpp(ctx: ContextoAcesso): ContextoAcesso {
    const tenantId = ctx.exigirTenant();
    if (!ctx.usuarioId) throw new ErroProibido();
    return ContextoAcesso.deUsuario({ usuarioId: ctx.usuarioId, usuarioNome: AUTOR_PARA_O_CLIENTE, tenantId, papel: ctx.papel as Papel, requestId: ctx.requestId }).paraTenant(tenantId);
  }

  private exigirUpp(ctx: ContextoAcesso): void {
    if (!ctx.ehUpp) throw new ErroProibido();
  }
}
