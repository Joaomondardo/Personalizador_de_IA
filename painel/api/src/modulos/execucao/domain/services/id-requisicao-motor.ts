import { randomUUID } from 'node:crypto';

/**
 * O middleware de request id só aceita `[A-Za-z0-9._-]{8,64}`; fora disso gera outro id e o gateway
 * perderia a correlação (e a chave de idempotência da ação). O sufixo aleatório torna o id único por
 * execução: duas execuções da mesma requisição nunca compartilham a chave de idempotência.
 */
export function idRequisicaoParaMotor(requestIdOrigem: string, sufixo: string = randomUUID().slice(0, 8)): string {
  const base = requestIdOrigem.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 50) || 'exec';
  return `${base}.${sufixo}`;
}
