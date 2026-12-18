import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AtualizarProvedorUseCase } from '../../application/use-cases/atualizar-provedor.use-case';
import { CriarProvedorUseCase } from '../../application/use-cases/criar-provedor.use-case';
import { ListarProvedoresUseCase } from '../../application/use-cases/listar-provedores.use-case';
import { RemoverProvedorUseCase } from '../../application/use-cases/remover-provedor.use-case';
import {
  type AtualizarProvedorCorpo,
  atualizarProvedorSchema,
  type CriarProvedorCorpo,
  criarProvedorSchema,
  idProvedorSchema,
} from '../schemas/provedor.schema';

/** Gestão dos provedores GLOBAIS (`tenant_id IS NULL`): só a conta Upp. Cliente usa `/tenant/providers`. A credencial nunca sai (só `credencialFinal` e `temChave`). */
@Controller('providers')
@Papeis('MASTER')
export class ProvedoresController {
  constructor(
    private readonly listar: ListarProvedoresUseCase,
    private readonly criar: CriarProvedorUseCase,
    private readonly atualizar: AtualizarProvedorUseCase,
    private readonly remover: RemoverProvedorUseCase,
  ) {}

  @Get()
  async todos(@Ctx() ctx: ContextoAcesso) {
    return { itens: await this.listar.executar(ctx) };
  }

  @Post()
  incluir(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(criarProvedorSchema)) corpo: CriarProvedorCorpo) {
    return this.criar.executar(ctx, corpo);
  }

  @Patch(':id')
  alterar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idProvedorSchema)) id: string,
    @Body(new PipeZod(atualizarProvedorSchema)) corpo: AtualizarProvedorCorpo,
  ) {
    return this.atualizar.executar(ctx, id, corpo);
  }

  /** Sem hard delete: desativa e apaga a credencial, se o provedor não estiver em uso. */
  @Delete(':id')
  excluir(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idProvedorSchema)) id: string) {
    return this.remover.executar(ctx, id);
  }
}
