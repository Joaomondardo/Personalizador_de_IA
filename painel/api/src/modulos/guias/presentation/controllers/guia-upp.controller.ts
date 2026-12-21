import { Controller, Get, Header } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { GUIA_UPP, type GuiaUpp } from '../../domain/guia-upp';

/** Guia da equipe Upp (a tela `/upp/guias`). O guia do cliente não passa por aqui: é conteúdo do próprio painel. */
@Controller('upp-guide')
export class GuiaUppController {
  @Get()
  @Papeis('MASTER', 'UPP')
  @Header('Cache-Control', 'no-store')
  obter(@Ctx() ctx: ContextoAcesso): GuiaUpp {
    // SEC-3: a checagem de conta da Upp não depende só do guard da rota.
    if (!ctx.ehUpp) throw new ErroProibido();
    return GUIA_UPP;
  }
}
