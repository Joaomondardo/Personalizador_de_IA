import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { ErroNaoAutenticado } from '../domain/erros';
import type { Papel } from '../domain/papeis';
import './tipos-express';

export const CHAVE_PUBLICO = 'upp:publico';
export const CHAVE_PAPEIS = 'upp:papeis';
export const CHAVE_SOMENTE_CLIENTE = 'upp:somente-cliente';
export const CHAVE_SESSAO_BASICA = 'upp:sessao-basica';

/** Rota sem sessão (entrada por link, webhook, saúde). Fica sob o throttler mais rígido. */
export const Publico = () => SetMetadata(CHAVE_PUBLICO, true);

/**
 * Tira a rota dos baldes do throttler (`padrao`, `publico` e `webhookIp`). `@SkipThrottle()` sem argumento
 * só afetaria um throttler chamado `default`, que não existe aqui. Para ajustar o limite de uma rota,
 * nomeie o balde: `@Throttle({ publico: { limit, ttl } })`.
 */
export const SemLimiteDeTaxa = () => SkipThrottle({ padrao: true, publico: true, webhookIp: true });

/**
 * Papéis aceitos na rota. Sem o decorator, qualquer usuário autenticado COM ACESSO entra (lista positiva de papéis no guard:
 * `UPP_SEM_ACESSO` e papel desconhecido recebem 403, salvo em rota `@SessaoBasica()` ou `@Publico()`).
 */
export const Papeis = (...papeis: Papel[]) => SetMetadata(CHAVE_PAPEIS, papeis);

/**
 * Rota que aceita qualquer sessão válida, inclusive a restrita da conta Upp sem concessão (`UPP_SEM_ACESSO`).
 * Só `GET /auth/sessao` usa (P9, §5.3): uma varredura de rotas confere.
 */
export const SessaoBasica = () => SetMetadata(CHAVE_SESSAO_BASICA, true);

/**
 * Rota de dado de cliente (agentes, bases, teste, consumo...). Exige o tipo da conta validado `CLIENTE` E um papel de cliente:
 * a conta Upp recebe 403 com qualquer papel, com um `acesso.negado` de motivo `upp_em_rota_de_cliente`.
 * Metadado próprio: não é derrubado por `@Papeis`.
 */
export const SomenteCliente = () => SetMetadata(CHAVE_SOMENTE_CLIENTE, true);

/** Contexto da conta autenticada (rota protegida). */
export const Ctx = createParamDecorator((_dados: unknown, ec: ExecutionContext): ContextoAcesso => {
  const req = ec.switchToHttp().getRequest<Request>();
  if (!req.ctx) throw new ErroNaoAutenticado();
  return req.ctx;
});

/** Contexto do sistema (global), só para rotas `@Publico()` que precisam agir sem sessão, como a entrada por link. */
export const CtxSistema = createParamDecorator((_dados: unknown, ec: ExecutionContext): ContextoAcesso => {
  const req = ec.switchToHttp().getRequest<Request>();
  return ContextoAcesso.sistema(req.requestId);
});

export const RequestId = createParamDecorator((_dados: unknown, ec: ExecutionContext): string => {
  return ec.switchToHttp().getRequest<Request>().requestId ?? 'sem-id';
});
