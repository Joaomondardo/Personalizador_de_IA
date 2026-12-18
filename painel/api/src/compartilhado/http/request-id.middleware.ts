import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { armazenamentoRequisicao } from '../infrastructure/contexto-requisicao';
import './tipos-express';

const FORMATO_VALIDO = /^[A-Za-z0-9._-]{8,64}$/;

/** Aceita o X-Request-Id de quem chama (se bem formado), senão gera um; devolve no cabeçalho. */
export function middlewareRequestId(req: Request, res: Response, next: NextFunction): void {
  const recebido = req.header('x-request-id');
  const requestId = recebido && FORMATO_VALIDO.test(recebido) ? recebido : randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  armazenamentoRequisicao.run({ requestId }, next);
}
