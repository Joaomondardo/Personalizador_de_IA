/**
 * Endereco completo do webhook: a origem em que o painel esta aberto seguida do caminho. O webhook e servido na mesma
 * origem do painel (em producao pelo proxy; em desenvolvimento pelo rewrite de /webhooks em next.config.ts).
 */
export function enderecoCompleto(caminho: string): string {
  return typeof window === 'undefined' ? caminho : `${window.location.origin}${caminho}`;
}
