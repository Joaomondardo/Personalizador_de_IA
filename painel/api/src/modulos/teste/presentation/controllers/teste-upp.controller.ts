import { Body, Controller, Get, Header, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { TesteApi } from '../../application/api/teste.api';
import { PipeIdAgenteDaEmpresa } from '../pipes';
import { type EnviarMensagemEntrada, enviarMensagemSchema, paraEntradaTeste } from '../schemas/teste.schema';

const empresa = () => new PipeZod(z.string().uuid());

/**
 * Chat de teste do agente pela equipe Upp (DEV-361, entrega 6): os mesmos casos de uso das rotas do cliente, com o contexto fechado na empresa
 * da URL. Cota própria de 200 mensagens por dia em cada empresa. Sem o serializador do cliente: a Upp vê os trechos usados na resposta (P3).
 * `no-store`: nada disto fica em cache.
 */
@Controller('tenants/:id/agents')
@Papeis('MASTER', 'UPP')
export class TesteUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(TesteApi) private readonly teste: TesteApi,
  ) {}

  @Get(':agentId/test')
  @Header('Cache-Control', 'no-store')
  async obter(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeIdAgenteDaEmpresa) agentId: string) {
    return this.teste.obterEstado(await this.empresas.contextoDaEmpresa(ctx, id), agentId);
  }

  @Post(':agentId/test/messages')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async enviar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeIdAgenteDaEmpresa) agentId: string,
    @Body(new PipeZod(enviarMensagemSchema)) corpo: EnviarMensagemEntrada,
  ) {
    return this.teste.enviarMensagem(await this.empresas.contextoDaEmpresa(ctx, id), agentId, paraEntradaTeste(corpo));
  }

  @Post(':agentId/test/restart')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async reiniciar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeIdAgenteDaEmpresa) agentId: string) {
    return this.teste.reiniciar(await this.empresas.contextoDaEmpresa(ctx, id), agentId);
  }
}
