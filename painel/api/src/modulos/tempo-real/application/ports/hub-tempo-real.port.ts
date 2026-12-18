import type { Assinante } from '../../domain/entrega';

export interface ConexaoSse extends Assinante {
  /** Identifica a sessão (cookie). O limite de conexões vale por sessão, não por ator: uma empresa sem `pessoaId` tem um só ator. */
  sessaoId?: string;
  escrever(texto: string): void;
  /** Expiração do cookie de sessão (ms desde a época): a conexão é fechada nesse horário. */
  expiraEmMs?: number;
  /** Fecha a resposta SSE (chamado pelo hub quando a sessão expira ou deixa de valer). */
  encerrar?(): void;
}

export interface HubTempoReal {
  /** Devolve a função que remove a conexão, ou `null` se a sessão já tem conexões demais. */
  registrar(conexao: ConexaoSse): (() => void) | null;
}

export const HUB_TEMPO_REAL = Symbol('HubTempoReal');
