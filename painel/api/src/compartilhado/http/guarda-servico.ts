import { createHash, timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ContextoAcesso } from '../domain/contexto-acesso';
import { ErroNaoAutenticado } from '../domain/erros';
import { AMBIENTE, type Ambiente } from '../infrastructure/ambiente';
import { ehRotaInterna } from './caminho';
import './tipos-express';

// Reexportado para quem já importava daqui; a regra vive em `caminho.ts` (normalização única).
export { ehRotaInterna };

function digest(valor: string): Buffer {
  return createHash('sha256').update(valor).digest();
}

/**
 * Tudo em `/internal/*` exige o token de serviço e nunca aceita sessão de usuário.
 * É global: um controller novo em /internal não consegue esquecer a proteção.
 */
@Injectable()
export class GuardaServico implements CanActivate {
  constructor(@Inject(AMBIENTE) private readonly ambiente: Ambiente) {}

  canActivate(ec: ExecutionContext): boolean {
    const req = ec.switchToHttp().getRequest<Request>();
    if (!ehRotaInterna(req)) return true;
    const cabecalho = req.header('authorization') ?? '';
    const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : '';
    if (!token || !timingSafeEqual(digest(token), digest(this.ambiente.GATEWAY_TOKEN_SERVICO))) {
      throw new ErroNaoAutenticado('Token de serviço inválido.', 'TOKEN_SERVICO_INVALIDO');
    }
    req.ctx = ContextoAcesso.sistema(req.requestId);
    return true;
  }
}
