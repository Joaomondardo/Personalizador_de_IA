import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { UsoDaBaseApi } from '../../../agentes/application/api/uso-da-base.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { BaseDeProdutosApi, CARD_DOS_PRODUTOS } from '../../../conhecimento/application/api/base-de-produtos.api';
import { ProdutosNaBaseApi, type ProdutosNaBase } from '../../../empresas/application/api/produtos-na-base.api';
import { montarPreviaCorte, type PreviaCorte, type RevisaoVista } from '../../domain/previa-corte';
import { corteBloqueado, jaNaBase, naoCopiados, previaDesatualizada } from '../erros';
import { ConsultarProdutosNaBaseUseCase, type EstadoDosProdutos } from './consultar-produtos-na-base.use-case';

/** Prévia do corte e `COPIADO → CORTADO` (seção 4.6): a base passa a ser a única fonte dos produtos em toda a empresa. */
@Injectable()
export class CortarProdutosUseCase {
  constructor(
    private readonly transacao: Transacao,
    @Inject(ProdutosNaBaseApi) private readonly produtos: ProdutosNaBaseApi,
    @Inject(BaseDeProdutosApi) private readonly base: BaseDeProdutosApi,
    @Inject(UsoDaBaseApi) private readonly uso: UsoDaBaseApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    private readonly consultar: ConsultarProdutosNaBaseUseCase,
  ) {}

  previa(ctxUpp: ContextoAcesso, tenantId: string): Promise<PreviaCorte> {
    const ctx = ctxUpp.paraTenant(tenantId);
    return this.transacao.executar(ctx, async (t) => {
      await this.produtos.exigirEmpresa(ctx, tenantId, t);
      return this.montar(ctx, this.exigirCopiado(await this.produtos.obter(ctx, tenantId, t)), false, t);
    });
  }

  cortar(ctxUpp: ContextoAcesso, tenantId: string, assinatura: string): Promise<EstadoDosProdutos> {
    const ctx = ctxUpp.paraTenant(tenantId);
    return this.transacao.executar(ctx, async (t) => {
      const linha = this.exigirCopiado((await this.produtos.travar(ctx, tenantId, t)).linha);
      // Refeita com os agentes e a base travados: nada muda entre a conferência e o corte.
      const previa = await this.montar(ctx, linha, true, t);
      if (previa.assinatura !== assinatura) throw previaDesatualizada();
      if (!previa.pronto) throw corteBloqueado(previa.bloqueios);
      const { baseId, itemLogicoId, revisaoId, hashOrigem } = linha;
      await this.produtos.gravar(ctx, tenantId, { estado: 'CORTADO', baseId, itemLogicoId, revisaoId, hashOrigem, marcar: 'cortadoEm', revisaoLida: linha.revisao }, t);
      await this.auditoria.registrar(
        ctx,
        { tipo: 'empresa.produtos_cortados', entidade: 'tenant', entidadeId: tenantId, resumo: 'A empresa passou a usar os produtos e serviços da base.', mudancas: { quantidadeAgentes: previa.agentes.length, assinatura } },
        t,
      );
      return this.consultar.executar(ctx, t);
    });
  }

  private exigirCopiado(linha: ProdutosNaBase | null): ProdutosNaBase {
    if (linha?.estado === 'CORTADO') throw jaNaBase();
    if (linha?.estado !== 'COPIADO') throw naoCopiados();
    return linha;
  }

  /** Ordem das travas: agentes e depois a base, a mesma de quem vincula ou publica. */
  private async montar(ctx: ContextoAcesso, linha: ProdutosNaBase, bloquear: boolean, t: TransacaoCtx): Promise<PreviaCorte> {
    const todos = await this.uso.porAgente(ctx, { baseId: linha.baseId, cardId: CARD_DOS_PRODUTOS, bloquear }, t);
    const agentes = todos.filter((a) => a.temCard);
    const base = await this.base.situacao(ctx, linha.baseId, linha.itemLogicoId, { bloquear }, t);
    const ids = agentes.flatMap((a) => [a.revisaoPublicada, a.revisaoNoRascunho]).filter((id): id is string => id !== null);
    const revisoes = await this.base.revisoes(ctx, linha.itemLogicoId, [linha.revisaoId, ...ids], t);
    const vista = (id: string | null): RevisaoVista | null => {
      if (id === null) return null;
      const r = revisoes.get(id);
      return { id, numero: r?.numero ?? 0, itemPronto: r?.itemPronto ?? false };
    };
    return montarPreviaCorte({
      revisaoDaLinha: linha.revisao,
      baseId: linha.baseId,
      baseArquivada: base.arquivada,
      revisaoAtualId: base.revisaoAtual.id,
      itemId: base.item?.id ?? null,
      itemPronto: base.item?.pronto ?? false,
      numeroDaCopia: vista(linha.revisaoId)?.numero ?? 0,
      agentes: agentes.map((a) => ({ agenteId: a.agenteId, nome: a.nome, status: a.status, versaoPublicadaId: a.versaoPublicadaId, publicada: vista(a.revisaoPublicada), rascunho: vista(a.revisaoNoRascunho) })),
      publicadosSemCard: todos.filter((a) => !a.temCard && a.versaoPublicadaId !== null).map(({ agenteId, nome }) => ({ agenteId, nome })),
    });
  }
}
