import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { CartaoSelecao, EstadoBaseParaTeste, ItensNaoProntosDoCard, RevisaoResolvida, VinculoBase, VinculoValidado } from '../../domain/revisao';

export { EVENTO_BASE_REVISADA, eventoBaseRevisada } from '../../domain/eventos/base-revisada';
export type { DadosBaseRevisada, MotivoRevisao } from '../../domain/eventos/base-revisada';
export type { CartaoSelecao, EstadoBaseParaTeste, ItensNaoProntosDoCard, MotivoVinculoInvalido, RevisaoResolvida, VinculoBase, VinculoValidado } from '../../domain/revisao';

export interface ConhecimentoApi {
  /**
   * Para cada vínculo (na mesma ordem), diz se a base existe NA EMPRESA do contexto, se está arquivada e se a
   * revisão pertence à base. Base de outra empresa aparece como `BASE_INEXISTENTE`. O módulo `agentes` usa
   * isto para marcar "opção indisponível" e recusar teste e publicação.
   */
  validarRevisoes(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<VinculoValidado[]>;
  /**
   * Dados para compilar o snapshot: nome da base, número e modelo de embedding de cada revisão, se a base está
   * arquivada e se a revisão ficou desatualizada. Vínculos que não resolvem (outra empresa, revisão alheia) ficam de fora.
   */
  revisoesDoRascunho(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<RevisaoResolvida[]>;
  /** Cards das bases não arquivadas que já têm revisão atual (etapa "Conhecimento" do agente). `busca` filtra por nome e descrição. */
  listarParaSelecao(ctx: ContextoAcesso, filtro?: { busca?: string }, t?: TransacaoCtx): Promise<CartaoSelecao[]>;
  /**
   * Estado da base da empresa do contexto para o "Testar base": revisão atual, modelo de embedding e contagem de itens por situação (sem texto).
   * Base de outra empresa ou inexistente: `ErroNaoEncontrado` (404 `BASE_NAO_ENCONTRADA`). Base arquivada é devolvida, marcada.
   */
  estadoParaTeste(ctx: ContextoAcesso, baseId: string): Promise<EstadoBaseParaTeste>;
  /**
   * Cards da base (E3) que têm ao menos um item PRONTO nas revisões vinculadas (o par base + revisão do rascunho do agente).
   * O módulo `agentes` compara com os cards obrigatórios do agente do catálogo para a pendência de publicação.
   */
  cardsPreenchidos(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<string[]>;
  /**
   * Cards (E3) com item processando ou com erro nas revisões vinculadas, por base. Só para a tela explicar por que o card está vazio:
   * esses itens não contam em `cardsPreenchidos` nem para publicar.
   */
  itensNaoProntosDosCards(ctx: ContextoAcesso, vinculos: VinculoBase[], t?: TransacaoCtx): Promise<ItensNaoProntosDoCard[]>;
}

export const ConhecimentoApi = Symbol('ConhecimentoApi');
