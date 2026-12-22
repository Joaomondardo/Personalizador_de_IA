import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EntradaChecagem } from '../../domain/services/checagem-conflito';

export interface ResultadoVerificacao {
  /** Resposta crua da IA (ainda não validada): quem valida é `validarResposta`. */
  resposta: unknown;
  modo: 'REAL' | 'DEMONSTRACAO';
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  /** Só o id do provedor; nunca a chave. */
  provedorId: string | null;
}

/**
 * Quem confere se as regras se contradizem. Falha com `ErroChecagem` (motivo conhecido); qualquer outro erro o serviço trata como ERRO_PROVEDOR.
 * `sinal` aborta a chamada quando o prazo acaba.
 */
export interface VerificadorConflitos {
  verificar(ctx: ContextoAcesso, entrada: EntradaChecagem, sinal: AbortSignal): Promise<ResultadoVerificacao>;
}

export const VERIFICADOR_CONFLITOS = Symbol('VERIFICADOR_CONFLITOS');
