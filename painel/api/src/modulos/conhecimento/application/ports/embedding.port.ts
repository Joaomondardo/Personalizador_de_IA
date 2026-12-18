import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

/** Gera vetores de 1536 dimensões para uma lista de textos, na ordem recebida. */
export interface EmbeddingStrategy {
  readonly modelo: string;
  gerar(textos: string[]): Promise<number[][]>;
}

/**
 * Escolhe a estratégia pelo modelo registrado na revisão (arquitetura, seção 9). Lança
 * `ErroProcessamento` quando o modelo não é conhecido ou falta a chave do provedor.
 */
export interface EmbeddingFactory {
  obter(ctx: ContextoAcesso, modelo: string): Promise<EmbeddingStrategy>;
}

export const EMBEDDING_FACTORY = Symbol('EMBEDDING_FACTORY');
