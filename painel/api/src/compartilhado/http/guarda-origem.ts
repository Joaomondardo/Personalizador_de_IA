import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ErroProibido } from '../domain/erros';
import { AMBIENTE, type Ambiente, ehLoopback } from '../infrastructure/ambiente';
import { ehRotaInterna, ehWebhook } from './caminho';

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Proteção contra CSRF em mutações: o cabeçalho Origin precisa ser o do painel. Sem Origin a
 * mutação é recusada. Webhooks e /internal não vêm de navegador e usam segredo/token próprio.
 */
@Injectable()
export class GuardaOrigem implements CanActivate {
  private readonly permitidas: Set<string>;

  constructor(@Inject(AMBIENTE) ambiente: Ambiente) {
    const web = new URL(ambiente.WEB_URL);
    this.permitidas = new Set([web.origin]);
    // localhost e 127.0.0.1 só quando o próprio WEB_URL é local: com painel público a única origem é WEB_URL.
    if (ehLoopback(ambiente.WEB_URL)) {
      this.permitidas.add(`http://localhost:${ambiente.WEB_PORTA}`);
      this.permitidas.add(`http://127.0.0.1:${ambiente.WEB_PORTA}`);
    }
  }

  canActivate(ec: ExecutionContext): boolean {
    const req = ec.switchToHttp().getRequest<Request>();
    if (METODOS_SEGUROS.has(req.method) || ehRotaInterna(req) || ehWebhook(req)) return true;
    const origem = req.header('origin');
    if (!origem || !this.permitidas.has(origem)) {
      throw new ErroProibido('Origem da requisição não permitida.', 'ORIGEM_INVALIDA');
    }
    return true;
  }
}
