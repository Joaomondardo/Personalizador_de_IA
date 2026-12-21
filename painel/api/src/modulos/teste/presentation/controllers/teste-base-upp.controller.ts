import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ObterEstadoTesteBaseUseCase } from '../../application/use-cases/obter-estado-teste-base.use-case';
import { TestarBaseUseCase } from '../../application/use-cases/testar-base.use-case';
import { PipeIdBaseDaEmpresa } from '../pipes';
import { type PerguntaBaseEntrada, perguntaBaseSchema } from '../schemas/teste-base.schema';

const empresa = () => new PipeZod(z.string().uuid());

/**
 * "Testar base" pela equipe Upp (DEV-361, entrega 6): os mesmos casos de uso das rotas do cliente, com o contexto fechado na empresa da URL.
 * Cota própria de 100 perguntas por dia em cada empresa e sempre com a chave da Upp. `no-store`: nada disto fica em cache.
 */
@Controller('tenants/:id/knowledge-bases')
@Papeis('MASTER', 'UPP')
export class TesteBaseUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(ObterEstadoTesteBaseUseCase) private readonly estado: ObterEstadoTesteBaseUseCase,
    @Inject(TestarBaseUseCase) private readonly testar: TestarBaseUseCase,
  ) {}

  @Get(':baseId/test')
  @Header('Cache-Control', 'no-store')
  async obter(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeIdBaseDaEmpresa) baseId: string) {
    return this.estado.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId);
  }

  @Post(':baseId/test/questions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async perguntar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeIdBaseDaEmpresa) baseId: string,
    @Body(new PipeZod(perguntaBaseSchema)) corpo: PerguntaBaseEntrada,
  ) {
    return this.testar.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, corpo.pergunta);
  }
}
