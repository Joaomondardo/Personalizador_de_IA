import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { ItemRef } from '../../domain/nova-revisao';
import type { ItensNaoProntosDoCard, MotivoVinculoInvalido } from '../../domain/revisao';
import type {
  BaseConhecimento,
  CartaoSelecao,
  FiltroBases,
  ItemConhecimento,
  ItemParaProcessar,
  NovoItem,
  ResumoBase,
  RevisaoHistorico,
  StatusItem,
  TipoBase,
} from '../../domain/tipos';

export interface RevisaoBasica {
  id: string;
  baseId: string;
  numero: number;
  modeloEmbedding: string;
}

export interface NovaRevisao {
  baseId: string;
  numero: number;
  modeloEmbedding: string;
  resumo: string;
  itens: ItemRef[];
}

export interface ChunkParaGravar {
  ordem: number;
  texto: string;
  embedding: number[];
}

export interface ItemOrfao {
  itemId: string;
  tenantId: string;
  baseId: string;
}

export type { MotivoVinculoInvalido };

/** Toda consulta filtra por `ctx.tenantId`, mesmo em escopo global (MASTER e UPP). */
export interface ConhecimentoRepositorio {
  criarBase(ctx: ContextoAcesso, dados: { nome: string; descricao: string; tipo: TipoBase }, t?: TransacaoCtx): Promise<BaseConhecimento>;
  /** `bloquear` trava a linha da base até o fim da transação (serializa a criação de revisões). */
  obterBase(ctx: ContextoAcesso, baseId: string, opcoes?: { bloquear?: boolean }, t?: TransacaoCtx): Promise<BaseConhecimento | null>;
  atualizarBase(ctx: ContextoAcesso, baseId: string, dados: { nome?: string; descricao?: string }, t?: TransacaoCtx): Promise<void>;
  definirArquivamento(ctx: ContextoAcesso, baseId: string, arquivadaEm: Date | null, t?: TransacaoCtx): Promise<void>;
  listarBases(ctx: ContextoAcesso, filtro: FiltroBases, t?: TransacaoCtx): Promise<ResumoBase[]>;
  obterResumoBase(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<ResumoBase | null>;
  listarParaSelecao(ctx: ContextoAcesso, busca: string | undefined, t?: TransacaoCtx): Promise<CartaoSelecao[]>;

  inserirItem(ctx: ContextoAcesso, item: NovoItem, t?: TransacaoCtx): Promise<ItemConhecimento>;
  /** Consumo de uma leitura por IA (só inserção; sem texto nem nome de arquivo). */
  registrarUsoVisao(ctx: ContextoAcesso, uso: NovoUsoVisao, t?: TransacaoCtx): Promise<void>;
  /**
   * Soma `paginas` à conta do dia de Brasília da empresa do contexto, só se couber em `limite`. Atômica: leituras simultâneas não passam do
   * limite. Devolve o dia reservado (AAAA-MM-DD) ou `null` se não couber.
   */
  reservarPaginasVisao(ctx: ContextoAcesso, r: { paginas: number; limite: number; agora: Date }, t?: TransacaoCtx): Promise<string | null>;
  /** Páginas já reservadas no dia de Brasília de `agora`. Só para escolher o texto da recusa: quem garante o limite é a reserva. */
  paginasVisaoDoDia(ctx: ContextoAcesso, agora: Date, t?: TransacaoCtx): Promise<number>;
  /** Desfaz uma reserva, no dia em que ela foi feita. */
  devolverPaginasVisao(ctx: ContextoAcesso, r: { paginas: number; dia: string }, t?: TransacaoCtx): Promise<void>;
  /** Totais da empresa no intervalo `[de, ate)`. */
  resumirUsoVisao(ctx: ContextoAcesso, de: Date, ate: Date): Promise<ResumoUsoVisao>;
  obterItem(ctx: ContextoAcesso, baseId: string, itemId: string, t?: TransacaoCtx): Promise<ItemConhecimento | null>;
  obterItemParaProcessar(ctx: ContextoAcesso, itemId: string, t?: TransacaoCtx): Promise<ItemParaProcessar | null>;
  listarItensDaRevisao(ctx: ContextoAcesso, revisaoId: string, t?: TransacaoCtx): Promise<ItemConhecimento[]>;
  salvarConteudoExtraido(ctx: ContextoAcesso, itemId: string, conteudo: string, tamanhoBytes: number, t?: TransacaoCtx): Promise<void>;
  /** Grava (ou regrava) os trechos do item: uma linha por `(item, ordem)`. */
  gravarChunks(ctx: ContextoAcesso, itemId: string, chunks: ChunkParaGravar[], t?: TransacaoCtx): Promise<void>;
  /** Muda o status só se o item está em `de`; devolve se mudou. */
  transitarItem(ctx: ContextoAcesso, itemId: string, de: StatusItem, para: StatusItem, erro: string | null, t?: TransacaoCtx): Promise<boolean>;
  /** Itens PROCESSANDO sem job pendente ou em execução (rotina de partida): vão para ERRO. */
  marcarOrfaosComoErro(ctx: ContextoAcesso, erro: string): Promise<ItemOrfao[]>;
  /** Dados do job de processamento (do próprio tenant) para limpar o que ele deixou: item e arquivo temporário. */
  dadosDoJobDeProcessamento(ctx: ContextoAcesso, jobId: string): Promise<{ baseId: string; itemId: string; arquivo?: string } | null>;

  ultimaRevisao(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<RevisaoBasica | null>;
  referenciasDaRevisao(ctx: ContextoAcesso, revisaoId: string, t?: TransacaoCtx): Promise<ItemRef[]>;
  /** Ids de card (E3) com ao menos um item PRONTO nas revisões dadas, da empresa do contexto. Sem repetição. */
  cardsProntosDasRevisoes(ctx: ContextoAcesso, revisaoIds: string[], t?: TransacaoCtx): Promise<string[]>;
  /** Itens de card (E3) PROCESSANDO ou em ERRO nas revisões dadas, da empresa do contexto, contados por card e base. */
  itensNaoProntosDosCards(ctx: ContextoAcesso, revisaoIds: string[], t?: TransacaoCtx): Promise<ItensNaoProntosDoCard[]>;
  /** Cria a revisão imutável com seus itens e aponta a base para ela. */
  inserirRevisao(ctx: ContextoAcesso, nova: NovaRevisao, t?: TransacaoCtx): Promise<RevisaoBasica>;
  listarRevisoes(ctx: ContextoAcesso, baseId: string, t?: TransacaoCtx): Promise<RevisaoHistorico[]>;

  basesPorIds(ctx: ContextoAcesso, ids: string[], t?: TransacaoCtx): Promise<BaseConhecimento[]>;
  revisoesPorIds(ctx: ContextoAcesso, ids: string[], t?: TransacaoCtx): Promise<RevisaoBasica[]>;
}

export const CONHECIMENTO_REPOSITORIO = Symbol('CONHECIMENTO_REPOSITORIO');

export interface NovoUsoVisao {
  tenantId: string;
  baseId: string;
  itemId: string;
  modelo: string;
  midia: string;
  tokensEntrada: number;
  tokensSaida: number;
  duracaoMs: number;
  /** Imagem = 1; PDF = páginas do arquivo. */
  paginas: number;
}

export interface ResumoUsoVisao {
  arquivos: number;
  tokensEntrada: number;
  tokensSaida: number;
}
