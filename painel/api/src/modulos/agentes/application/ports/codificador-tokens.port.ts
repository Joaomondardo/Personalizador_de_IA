import type { Codificacao, Codificador } from '../../domain/services/contagem-tokens';

/**
 * Entrega os codificadores de tokens. Sem I/O de rede: os ranks vêm embutidos no pacote. Codificação desconhecida (`null`) ou que falhe ao
 * carregar volta sem codificador, e a contagem cai na aproximação (nunca exceção).
 */
export interface CodificadorTokens {
  para(codificacao: Codificacao | null): Partial<Record<Codificacao, Codificador>>;
}

export const CODIFICADOR_TOKENS = Symbol('CodificadorTokens');
