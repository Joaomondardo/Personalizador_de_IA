import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';

/** Uma linha nova de `execution_traces`. O conteúdo já vem cifrado. */
export interface NovoRastro {
  tenantId: string;
  agenteId: string;
  versaoId: string;
  versaoNumero: number;
  canalTipo: string;
  conversaId: string;
  mensagemId: string;
  requestId: string;
  categoria: string;
  status: string | null;
  codigoFalha: string | null;
  encerramento: string | null;
  qtdFerramentas: number;
  qtdFontes: number;
  tokensEntrada: number;
  tokensSaida: number;
  duracaoMs: number;
  conteudoCifrado: string;
}

/** Uma conversa na lista, com o conteúdo cifrado da ÚLTIMA linha (só para tirar o nome do contato). */
export interface ResumoConversaRastro {
  conversaId: string;
  canalTipo: string;
  primeiraEm: Date;
  ultimaEm: Date;
  mensagens: number;
  falhas: number;
  ultimaId: string;
  ultimaCategoria: string;
  ultimaVersao: number;
  ultimoConteudoCifrado: string;
}

export interface FiltroConversas {
  limite: number;
  cursor?: string;
  somenteFalhas: boolean;
}

export interface PaginaConversasRastro {
  /**
   * Instante para exibir ("Lista de 14:32"; ISO com microssegundos, UTC): `clock_timestamp()` lido depois de tirado o snapshot na primeira
   * página, o mesmo do cursor nas seguintes. NÃO é o corte: a visibilidade é a do snapshot do Postgres no cursor (`tx_id`), então o
   * que chegou depois aparece ao recarregar. `proximoCursor` é assinado (HMAC) e preso à empresa e ao agente; cursor inválido: 400.
   */
  ate: string;
  itens: ResumoConversaRastro[];
  proximoCursor: string | null;
}

export interface LinhaRastro {
  id: string;
  criadoEm: Date;
  canalTipo: string;
  conversaId: string;
  versaoId: string;
  versaoNumero: number;
  requestId: string;
  categoria: string;
  status: string | null;
  codigoFalha: string | null;
  encerramento: string | null;
  tokensEntrada: number;
  tokensSaida: number;
  duracaoMs: number;
  conteudoCifrado: string;
}

/** Toda operação filtra por `ctx.tenantId` (além do RLS). Só inserção e leitura: a tabela é imutável para `painel_app`. */
export interface RastrosRepositorio {
  /** Idempotente pelo índice único (empresa, agente, canal, mensagem, request_id): retry do job não duplica. */
  inserir(ctx: ContextoAcesso, rastro: NovoRastro, t?: TransacaoCtx): Promise<void>;
  /**
   * Conversas do agente (por conversa e canal), mais recente primeiro, por cursor, congeladas no instante `ate` da primeira página.
   * `somenteFalhas`: com alguma linha em falha. Cursor ilegível: ErroValidacao (400).
   */
  listarConversas(ctx: ContextoAcesso, agenteId: string, filtro: FiltroConversas, t?: TransacaoCtx): Promise<PaginaConversasRastro>;
  /** As `limite` linhas mais recentes da conversa, em ordem crescente de criação. */
  linhasDaConversa(ctx: ContextoAcesso, agenteId: string, conversaId: string, limite: number, t?: TransacaoCtx): Promise<LinhaRastro[]>;
}

export const RASTROS_REPOSITORIO = Symbol('RastrosRepositorio');
