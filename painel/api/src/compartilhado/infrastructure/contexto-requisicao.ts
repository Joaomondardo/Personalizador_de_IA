import { AsyncLocalStorage } from 'node:async_hooks';

export interface ContextoRequisicao {
  requestId: string;
}

/** Propaga o X-Request-Id para logs e chamadas feitas durante a requisição. */
export const armazenamentoRequisicao = new AsyncLocalStorage<ContextoRequisicao>();

export function requestIdAtual(): string | undefined {
  return armazenamentoRequisicao.getStore()?.requestId;
}
