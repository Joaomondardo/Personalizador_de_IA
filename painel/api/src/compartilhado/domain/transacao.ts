import type { ContextoAcesso } from './contexto-acesso';

declare const marcaTransacao: unique symbol;

/**
 * Transação aberta, opaca para domínio e application: só a infraestrutura sabe o que há dentro.
 * Repositórios recebem `(ctx, ..., t?)`.
 */
export interface TransacaoCtx {
  readonly [marcaTransacao]: true;
}

/** Porta de transação: abre a transação já com o contexto de acesso (RLS) aplicado. */
export abstract class Transacao {
  /** Eventos emitidos com `EventBus.emitir(evento, t)` só saem depois do commit. */
  abstract executar<T>(ctx: ContextoAcesso, fn: (t: TransacaoCtx) => Promise<T>): Promise<T>;
}
