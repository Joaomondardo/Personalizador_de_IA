import { Body, Controller, Get, Put } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { IntegracaoContaUseCase } from '../../application/use-cases/integracao-conta.use-case';
import { integracaoSchema } from '../schemas/empresas.schema';

/** Integração da conta cliente (dado de cliente: a conta Upp recebe 403). */
@Controller('tenant/integration')
@SomenteCliente()
export class TenantIntegracaoController {
  constructor(private readonly integracao: IntegracaoContaUseCase) {}

  @Get()
  obter(@Ctx() ctx: ContextoAcesso) {
    return this.integracao.obter(ctx);
  }

  @Put()
  @Papeis('CLIENTE_GESTOR')
  gravar(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(integracaoSchema)) corpo: { uppchannelToken?: string | null }) {
    return this.integracao.gravar(ctx, corpo);
  }
}
