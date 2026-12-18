import { Body, Controller, Get, Header, HttpCode, Inject, Param, type PipeTransform, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { ObterEstadoTesteBaseUseCase } from '../../application/use-cases/obter-estado-teste-base.use-case';
import { TestarBaseUseCase } from '../../application/use-cases/testar-base.use-case';
import { idBaseSchema, type PerguntaBaseEntrada, perguntaBaseSchema } from '../schemas/teste-base.schema';

/** Id malformado é "não encontrado": não vaza nada e não chega ao banco. */
class PipeIdBase implements PipeTransform<string, string> {
  transform(v: string): string {
    if (!idBaseSchema.safeParse(v).success) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
    return v.toLowerCase();
  }
}

/**
 * "Testar base": só o gestor da empresa (a conta Upp e o leitor recebem 403; a Upp nunca vê conteúdo de base). Sem regra de negócio:
 * valida, delega e devolve. Pergunta, resposta e trechos nunca são gravados nem logados. `no-store`: nada disto fica em cache.
 */
@Controller('knowledge-bases')
@SomenteCliente()
@Papeis('CLIENTE_GESTOR')
export class TesteBaseController {
  constructor(
    @Inject(ObterEstadoTesteBaseUseCase) private readonly estado: ObterEstadoTesteBaseUseCase,
    @Inject(TestarBaseUseCase) private readonly testar: TestarBaseUseCase,
  ) {}

  @Get(':id/test')
  @Header('Cache-Control', 'no-store')
  obter(@Ctx() ctx: ContextoAcesso, @Param('id', PipeIdBase) id: string) {
    return this.estado.executar(ctx, id);
  }

  @Post(':id/test/questions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  perguntar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeIdBase) id: string, @Body(new PipeZod(perguntaBaseSchema)) corpo: PerguntaBaseEntrada) {
    return this.testar.executar(ctx, id, corpo.pergunta);
  }
}
