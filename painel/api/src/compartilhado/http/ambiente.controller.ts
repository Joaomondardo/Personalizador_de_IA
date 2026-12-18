import { Controller, Get, Inject } from '@nestjs/common';
import type { ContextoAcesso } from '../domain/contexto-acesso';
import { ErroProibido } from '../domain/erros';
import { AMBIENTE, type Ambiente } from '../infrastructure/ambiente';
import { Ctx, Papeis } from './decorators';

/** Informação de ambiente só para a conta Upp (a tela `/upp/ambiente`). O `/saude` público não revela o modo. */
@Controller('ambiente')
export class AmbienteController {
  constructor(@Inject(AMBIENTE) private readonly ambiente: Ambiente) {}

  @Get()
  @Papeis('MASTER')
  obter(@Ctx() ctx: ContextoAcesso): { modo: 'demonstracao' | 'producao' } {
    // SEC-3: a checagem de MASTER não depende só do guard da rota.
    if (ctx.papel !== 'MASTER') throw new ErroProibido();
    return { modo: this.ambiente.MODO_DEMONSTRACAO ? 'demonstracao' : 'producao' };
  }
}
