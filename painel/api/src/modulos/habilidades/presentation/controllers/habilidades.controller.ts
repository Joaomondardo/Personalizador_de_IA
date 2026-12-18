import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AtualizarHabilidadeUseCase } from '../../application/use-cases/atualizar-habilidade.use-case';
import { ListarCatalogoHabilidadesUseCase } from '../../application/use-cases/listar-catalogo-habilidades.use-case';
import {
  type AtualizarHabilidadeEntrada,
  atualizarHabilidadeSchema,
  chaveHabilidadeSchema,
} from '../schemas/atualizar-habilidade.schema';

/** Catálogo bruto: só a Upp. O cliente recebe as habilidades pelo perfil projetado. */
@Controller('skills')
@Papeis('MASTER')
export class HabilidadesController {
  constructor(
    private readonly listar: ListarCatalogoHabilidadesUseCase,
    private readonly atualizar: AtualizarHabilidadeUseCase,
  ) {}

  @Get()
  async catalogo(@Ctx() ctx: ContextoAcesso) {
    return { itens: await this.listar.executar(ctx) };
  }

  @Patch(':chave')
  alterar(
    @Ctx() ctx: ContextoAcesso,
    @Param('chave', new PipeZod(chaveHabilidadeSchema)) chave: string,
    @Body(new PipeZod(atualizarHabilidadeSchema)) corpo: AtualizarHabilidadeEntrada,
  ) {
    return this.atualizar.executar(ctx, chave, corpo);
  }
}
