import { Controller, Get, Inject, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { Ctx, SemLimiteDeTaxa } from '../../../../compartilhado/http/decorators';
import { HUB_TEMPO_REAL, type HubTempoReal } from '../../application/ports/hub-tempo-real.port';

const BATIMENTO_MS = 25_000;

@Controller()
export class EventosController {
  constructor(@Inject(HUB_TEMPO_REAL) private readonly hub: HubTempoReal) {}

  /** SSE: `GET /eventos`, autenticado pelo cookie de sessão, filtrado por tenant e usuário. */
  @Get('eventos')
  @SemLimiteDeTaxa()
  abrir(@Ctx() ctx: ContextoAcesso, @Req() req: Request, @Res() res: Response): void {
    const remover = this.hub.registrar({
      tenantId: ctx.exigirTenant(),
      usuarioId: ctx.usuarioId ?? '',
      sessaoId: `${ctx.exigirTenant()}|${ctx.usuarioId ?? ''}|${req.sessaoEmitidaEmMs ?? 0}`,
      escrever: (texto) => void res.write(texto),
      expiraEmMs: req.sessaoExpiraEmMs,
      encerrar: () => res.end(),
    });
    if (!remover) {
      throw new ErroAplicacao('MUITAS_CONEXOES', 'Há conexões abertas demais para esta sessão. Feche outras abas e tente de novo.', 429);
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 3000\n\n');

    const batimento = setInterval(() => res.write(': ping\n\n'), BATIMENTO_MS);
    req.on('close', () => {
      clearInterval(batimento);
      remover();
    });
  }
}
