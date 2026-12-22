import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { CartaoSelecao, ItensNaoProntosDoCard, RevisaoResolvida, VinculoBase, VinculoValidado } from '../../domain/revisao';
import { CONHECIMENTO_REPOSITORIO, type ConhecimentoRepositorio } from '../ports/conhecimento-repositorio.port';

const unicos = (ids: string[]) => [...new Set(ids)];

/** Consultas que o módulo `agentes` faz sobre os vínculos do rascunho. Tudo filtrado pelo tenant do contexto. */
@Injectable()
export class ConsultarVinculosUseCase {
  constructor(@Inject(CONHECIMENTO_REPOSITORIO) private readonly repositorio: ConhecimentoRepositorio) {}

  /** Cards (E3) com item pronto nas revisões vinculadas. Revisão de outra empresa não conta (o repositório filtra pelo tenant). */
  async cardsProntos(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<string[]> {
    ctx.exigirTenant();
    if (!vinculos.length) return [];
    return this.repositorio.cardsProntosDasRevisoes(ctx, unicos(vinculos.map((v) => v.revisaoId)), t);
  }

  /** Cards (E3) com item processando ou com erro nas revisões vinculadas, por base. */
  async itensNaoProntosDosCards(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<ItensNaoProntosDoCard[]> {
    ctx.exigirTenant();
    if (!vinculos.length) return [];
    return this.repositorio.itensNaoProntosDosCards(ctx, unicos(vinculos.map((v) => v.revisaoId)), t);
  }

  /**
   * Base ou revisão de outra empresa aparece como inexistente (não vaza que o id existe em outro tenant).
   */
  async validar(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<VinculoValidado[]> {
    ctx.exigirTenant();
    if (!vinculos.length) return [];
    const [bases, revisoes] = await Promise.all([
      this.repositorio.basesPorIds(ctx, unicos(vinculos.map((v) => v.baseId)), t),
      this.repositorio.revisoesPorIds(ctx, unicos(vinculos.map((v) => v.revisaoId)), t),
    ]);
    const basePorId = new Map(bases.map((b) => [b.id, b]));
    const revisaoPorId = new Map(revisoes.map((r) => [r.id, r]));
    return vinculos.map((v) => {
      const base = basePorId.get(v.baseId);
      const revisao = revisaoPorId.get(v.revisaoId);
      const baseExiste = base !== undefined;
      const baseArquivada = base?.arquivadaEm != null;
      const revisaoPertenceABase = revisao !== undefined && revisao.baseId === v.baseId;
      const motivo = !baseExiste
        ? 'BASE_INEXISTENTE'
        : baseArquivada
          ? 'BASE_ARQUIVADA'
          : !revisao
            ? 'REVISAO_INEXISTENTE'
            : !revisaoPertenceABase
              ? 'REVISAO_DE_OUTRA_BASE'
              : null;
      return { ...v, baseExiste, baseArquivada, revisaoPertenceABase, valido: motivo === null, motivo };
    });
  }

  /** Vínculos que resolvem (base da empresa e revisão da base). Inclui base arquivada, marcada. */
  async resolver(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<RevisaoResolvida[]> {
    ctx.exigirTenant();
    if (!vinculos.length) return [];
    const [bases, revisoes] = await Promise.all([
      this.repositorio.basesPorIds(ctx, unicos(vinculos.map((v) => v.baseId)), t),
      this.repositorio.revisoesPorIds(ctx, unicos(vinculos.map((v) => v.revisaoId)), t),
    ]);
    const basePorId = new Map(bases.map((b) => [b.id, b]));
    const revisaoPorId = new Map(revisoes.map((r) => [r.id, r]));
    const resolvidas: RevisaoResolvida[] = [];
    for (const v of vinculos) {
      const base = basePorId.get(v.baseId);
      const revisao = revisaoPorId.get(v.revisaoId);
      if (!base || !revisao || revisao.baseId !== base.id) continue;
      resolvidas.push({
        baseId: base.id,
        baseNome: base.nome,
        revisaoId: revisao.id,
        numero: revisao.numero,
        modeloEmbedding: revisao.modeloEmbedding,
        baseArquivada: base.arquivadaEm !== null,
        revisaoAtualId: base.revisaoAtualId,
        desatualizada: base.revisaoAtualId !== revisao.id,
      });
    }
    return resolvidas;
  }

  /** Bases não arquivadas com revisão atual, para a janela "Adicionar base" do agente. */
  paraSelecao(ctx: ContextoAcesso, busca: string | undefined, t?: TransacaoCtx): Promise<CartaoSelecao[]> {
    ctx.exigirTenant();
    return this.repositorio.listarParaSelecao(ctx, busca?.trim() || undefined, t);
  }
}
