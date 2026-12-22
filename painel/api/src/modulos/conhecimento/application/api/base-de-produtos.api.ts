import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';

/** Card do agente do catálogo a que o item copiado responde. */
export const CARD_DOS_PRODUTOS = 'produtos-servicos';

export interface CopiaParaBase {
  /** Texto do cadastro, já aparado. */
  texto: string;
  /** Resumo do texto: identifica a cópia na `origem` do item. */
  hash: string;
  /** Base e item da cópia anterior; `null` na primeira. */
  anterior: { baseId: string; itemLogicoId: string } | null;
}

export interface ResultadoCopiaParaBase {
  acao: 'criada' | 'atualizada';
  baseId: string;
  itemLogicoId: string;
  revisaoId: string;
  numeroRevisao: number;
}

export interface SituacaoBaseDeProdutos {
  arquivada: boolean;
  revisaoAtual: { id: string; numero: number };
  /** O item copiado na revisão atual; `null` se foi arquivado. */
  item: { id: string; pronto: boolean; texto: string } | null;
  /** Quantos itens, além do copiado, a revisão atual tem. */
  outrosItens: number;
}

export interface SituacaoRevisaoDeProdutos {
  numero: number;
  itemPronto: boolean;
}

/** Base de produtos e serviços da empresa do contexto (DEV-363). Só para o módulo `produtos-na-base`, em ações da Upp: quem chama já conferiu o papel. */
export interface BaseDeProdutosApi {
  copiar(ctx: ContextoAcesso, copia: CopiaParaBase, t: TransacaoCtx): Promise<ResultadoCopiaParaBase>;
  /** Com `bloquear`, trava a linha da base até o fim da transação. */
  situacao(ctx: ContextoAcesso, baseId: string, itemLogicoId: string, opcoes?: { bloquear?: boolean }, t?: TransacaoCtx): Promise<SituacaoBaseDeProdutos>;
  /** Número de cada revisão e se o item copiado está pronto nela. */
  revisoes(ctx: ContextoAcesso, itemLogicoId: string, revisaoIds: string[], t?: TransacaoCtx): Promise<Map<string, SituacaoRevisaoDeProdutos>>;
  /** Descarte da cópia: arquiva a base (item e revisões ficam dentro). */
  arquivar(ctx: ContextoAcesso, baseId: string, t: TransacaoCtx): Promise<void>;
}

export const BaseDeProdutosApi = Symbol('BaseDeProdutosApi');
