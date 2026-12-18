import { AsyncLocalStorage } from 'node:async_hooks';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const armazenamento = new AsyncLocalStorage<{ agenteId: string }>();

const comoUuid = (v: unknown): string | null => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null);

/** De quem é o job: `payload.agenteId` ou, nas continuações de sequência de envio, `payload.sequencia.agenteId`. */
export function agenteDoPayload(payload: Record<string, unknown>): string | null {
  const sequencia = payload.sequencia;
  const daSequencia = sequencia && typeof sequencia === 'object' ? comoUuid((sequencia as Record<string, unknown>).agenteId) : null;
  return comoUuid(payload.agenteId) ?? daSequencia;
}

/**
 * Roda o handler sabendo de que agente é o job. Tudo que o handler enfileirar sem dizer o agente (por exemplo o envio ao
 * canal, enfileirado pelo módulo `canais`) herda este agente: é assim que a fila de um agente pode ser cancelada inteira.
 */
export function comAgenteDoJob<T>(payload: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  const agenteId = agenteDoPayload(payload);
  return agenteId ? armazenamento.run({ agenteId }, fn) : fn();
}

/** Agente do job em execução neste fluxo assíncrono, ou `null` fora de um job de agente. */
export const agenteDoJobEmExecucao = (): string | null => armazenamento.getStore()?.agenteId ?? null;
