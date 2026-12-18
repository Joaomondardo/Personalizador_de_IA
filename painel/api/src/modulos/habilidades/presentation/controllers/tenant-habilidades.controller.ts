import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { HabilidadesDaEmpresaUseCase } from '../../application/use-cases/habilidades-da-empresa.use-case';
import { chaveHabilidadeSchema } from '../schemas/atualizar-habilidade.schema';

const alterarSchema = z.object({ habilitada: z.boolean() }).strict();

/** Habilidades da conta cliente (dado de cliente: a conta Upp usa `/skills`, o catálogo global). */
@Controller('tenant/skills')
@SomenteCliente()
export class TenantHabilidadesController {
  constructor(private readonly casos: HabilidadesDaEmpresaUseCase) {}

  @Get()
  async listar(@Ctx() ctx: ContextoAcesso) {
    return { itens: await this.casos.listar(ctx) };
  }

  @Patch(':chave')
  @Papeis('CLIENTE_GESTOR')
  alterar(
    @Ctx() ctx: ContextoAcesso,
    @Param('chave', new PipeZod(chaveHabilidadeSchema)) chave: string,
    @Body(new PipeZod(alterarSchema)) corpo: { habilitada: boolean },
  ) {
    return this.casos.alterar(ctx, chave, corpo.habilitada);
  }
}
