export type ResultadoTrava<T> = { obtida: true; valor: T } | { obtida: false };

/**
 * Exclusão mútua entre processos por chave (porta). A implementação de produção é o `pg_advisory_lock` do
 * Postgres em conexão própria (nunca dentro de uma transação de negócio: a transação fica curta).
 * Quem usa a trava garante só ordem e exclusão; a idempotência continua sendo do dado (chave única no banco).
 */
export abstract class TravaExclusiva {
  /**
   * Espera a vez e roda `fn` com exclusividade sobre a chave. Quem chama primeiro (neste processo) executa primeiro.
   * Lança se a espera passar do limite da implementação; a trava é solta mesmo se `fn` lançar.
   */
  abstract executar<T>(chave: string, fn: () => Promise<T>): Promise<T>;
  /** Não espera: se a chave está em uso (por qualquer processo), devolve `{ obtida: false }` sem rodar `fn`. */
  abstract tentar<T>(chave: string, fn: () => Promise<T>): Promise<ResultadoTrava<T>>;
}
