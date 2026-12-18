import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AlterarAcessoUseCase } from '../../application/use-cases/alterar-acesso.use-case';
import { AlterarDadosEmpresaUseCase } from '../../application/use-cases/alterar-dados-empresa.use-case';
import { AlterarLimiteUseCase } from '../../application/use-cases/alterar-limite.use-case';
import { CriarEmpresaUseCase } from '../../application/use-cases/criar-empresa.use-case';
import { ListarEmpresasUseCase } from '../../application/use-cases/listar-empresas.use-case';
import { ObterEmpresaUseCase } from '../../application/use-cases/obter-empresa.use-case';
import {
  type AlterarDadosDto,
  alterarAcessoSchema,
  alterarDadosSchema,
  alterarLimiteSchema,
  consultaEmpresasSchema,
  type CriarEmpresaDto,
  criarEmpresaSchema,
  idSchema,
} from '../schemas/empresas.schema';
import { empresaParaCliente, empresaParaUpp } from '../schemas/serializadores';

const id = () => new PipeZod(idSchema);

// Atenção à ordem: as rotas `tenants/atual/...` precisam vir antes de `tenants/:id/...`.
@Controller('tenants')
export class EmpresasController {
  constructor(
    private readonly listar: ListarEmpresasUseCase,
    private readonly obter: ObterEmpresaUseCase,
    private readonly criar: CriarEmpresaUseCase,
    private readonly alterarAcesso: AlterarAcessoUseCase,
    private readonly alterarLimite: AlterarLimiteUseCase,
    private readonly alterarDados: AlterarDadosEmpresaUseCase,
  ) {}

  @Get()
  @Papeis('MASTER', 'UPP')
  async listarEmpresas(@Ctx() ctx: ContextoAcesso, @Query(new PipeZod(consultaEmpresasSchema)) q: { busca?: string }) {
    return { itens: (await this.listar.executar(ctx, q.busca)).map(empresaParaUpp) };
  }

  @Post()
  @Papeis('MASTER')
  async criarEmpresa(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(criarEmpresaSchema)) corpo: CriarEmpresaDto) {
    return empresaParaUpp(await this.criar.executar(ctx, corpo));
  }

  // ---- a empresa da conta cliente (a conta Upp recebe 403: dado de cliente) ----

  @Get('atual/dados')
  @SomenteCliente()
  async dadosAtuais(@Ctx() ctx: ContextoAcesso) {
    return empresaParaCliente(await this.obter.atual(ctx));
  }

  @Patch('atual/dados')
  @SomenteCliente()
  @Papeis('CLIENTE_GESTOR')
  async alterarDadosAtuais(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(alterarDadosSchema)) corpo: AlterarDadosDto) {
    return empresaParaCliente(await this.alterarDados.executar(ctx, ctx.exigirTenant(), corpo));
  }

  // ---- gestão pela Upp ----

  @Get(':id')
  @Papeis('MASTER', 'UPP')
  async obterEmpresa(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return empresaParaUpp(await this.obter.executar(ctx, tenantId));
  }

  @Patch(':id/acesso')
  @Papeis('MASTER')
  async acesso(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', id()) tenantId: string,
    @Body(new PipeZod(alterarAcessoSchema)) corpo: { acessoHabilitado: boolean },
  ) {
    return empresaParaUpp(await this.alterarAcesso.executar(ctx, tenantId, corpo.acessoHabilitado));
  }

  @Patch(':id/limite')
  @Papeis('MASTER')
  async limite(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', id()) tenantId: string,
    @Body(new PipeZod(alterarLimiteSchema)) corpo: { limiteAgentes: number },
  ) {
    return empresaParaUpp(await this.alterarLimite.executar(ctx, tenantId, corpo.limiteAgentes));
  }

  @Patch(':id/dados')
  @Papeis('MASTER', 'UPP')
  async dados(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(alterarDadosSchema)) corpo: AlterarDadosDto) {
    return empresaParaUpp(await this.alterarDados.executar(ctx, tenantId, corpo));
  }
}
