import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AtualizarPerfilUseCase } from '../../application/use-cases/atualizar-perfil.use-case';
import { CriarPerfilUseCase } from '../../application/use-cases/criar-perfil.use-case';
import { DefinirEmpresasDoPerfilUseCase } from '../../application/use-cases/definir-empresas-do-perfil.use-case';
import { ListarPerfisUseCase } from '../../application/use-cases/listar-perfis.use-case';
import { ObterPerfilDetalheUseCase } from '../../application/use-cases/obter-perfil-detalhe.use-case';
import type { DefinicaoPerfil } from '../../domain/perfil';
import { modeloDePerfil } from '../../domain/services/visao-perfil';
import {
  definicaoPerfilSchema,
  type EmpresasDoPerfilCorpo,
  empresasDoPerfilSchema,
  idPerfilSchema,
} from '../schemas/perfil.schema';

@Controller('profiles')
export class PerfisController {
  constructor(
    private readonly listar: ListarPerfisUseCase,
    private readonly detalhar: ObterPerfilDetalheUseCase,
    private readonly criar: CriarPerfilUseCase,
    private readonly atualizar: AtualizarPerfilUseCase,
    private readonly definirEmpresas: DefinirEmpresasDoPerfilUseCase,
  ) {}

  /**
   * Administrador: todos, completos. Cliente (qualquer papel): só os da empresa, ativos e projetados. A equipe da Upp não vê o catálogo inteiro
   * (DEV-361, P13): lê o de cada empresa em `/tenants/:id/profiles`.
   */
  @Get()
  @Papeis('MASTER', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR')
  async todos(@Ctx() ctx: ContextoAcesso) {
    return { itens: await this.listar.executar(ctx) };
  }

  /** Folhas, tipos e regras padrão para montar a tela de perfil. Antes de `:id` para não ser lido como id. */
  @Get('modelo')
  @Papeis('MASTER')
  modelo() {
    return modeloDePerfil();
  }

  @Get(':id')
  @Papeis('MASTER', 'CLIENTE_GESTOR', 'CLIENTE_LEITOR')
  um(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idPerfilSchema)) id: string) {
    return this.detalhar.executar(ctx, id);
  }

  @Post()
  @Papeis('MASTER')
  incluir(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(definicaoPerfilSchema)) corpo: DefinicaoPerfil) {
    return this.criar.executar(ctx, corpo);
  }

  @Put(':id')
  @Papeis('MASTER')
  substituir(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idPerfilSchema)) id: string,
    @Body(new PipeZod(definicaoPerfilSchema)) corpo: DefinicaoPerfil,
  ) {
    return this.atualizar.executar(ctx, id, corpo);
  }

  @Put(':id/tenants')
  @Papeis('MASTER')
  empresas(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idPerfilSchema)) id: string,
    @Body(new PipeZod(empresasDoPerfilSchema)) corpo: EmpresasDoPerfilCorpo,
  ) {
    return this.definirEmpresas.executar(ctx, id, corpo);
  }
}
