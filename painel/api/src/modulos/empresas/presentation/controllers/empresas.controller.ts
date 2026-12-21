import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AlterarAcessoUseCase } from '../../application/use-cases/alterar-acesso.use-case';
import { AlterarLimiteVisaoUseCase } from '../../application/use-cases/alterar-limite-visao.use-case';
import { AlterarDadosEmpresaUseCase } from '../../application/use-cases/alterar-dados-empresa.use-case';
import { DadosEmpresaUseCase } from '../../application/use-cases/dados-empresa.use-case';
import { CriarEmpresaUseCase } from '../../application/use-cases/criar-empresa.use-case';
import { ListarEmpresasUseCase } from '../../application/use-cases/listar-empresas.use-case';
import { ObterEmpresaUseCase } from '../../application/use-cases/obter-empresa.use-case';
import {
  type AlterarDadosDto,
  alterarAcessoSchema,
  alterarLimiteVisaoSchema,
  alterarDadosSchema,
  type CompararVersoesEmpresaDto,
  compararVersoesEmpresaSchema,
  consultaEmpresasSchema,
  type CriarEmpresaDto,
  criarEmpresaSchema,
  type DescartarEmpresaDto,
  descartarEmpresaSchema,
  idSchema,
  numeroVersaoSchema,
  type PublicarEmpresaDto,
  publicarEmpresaSchema,
  type RestaurarEmpresaDto,
  restaurarEmpresaSchema,
  type SalvarRascunhoEmpresaDto,
  salvarRascunhoEmpresaSchema,
} from '../schemas/empresas.schema';
import { empresaParaCliente, empresaParaUpp } from '../schemas/serializadores';

const id = () => new PipeZod(idSchema);
const numero = () => new PipeZod(numeroVersaoSchema);

// Atenção à ordem: as rotas `tenants/atual/...` precisam vir antes de `tenants/:id/...`.
@Controller('tenants')
export class EmpresasController {
  constructor(
    private readonly listar: ListarEmpresasUseCase,
    private readonly obter: ObterEmpresaUseCase,
    private readonly criar: CriarEmpresaUseCase,
    private readonly alterarAcesso: AlterarAcessoUseCase,
    private readonly alterarLimiteVisao: AlterarLimiteVisaoUseCase,
    private readonly alterarDados: AlterarDadosEmpresaUseCase,
    private readonly dadosEmpresa: DadosEmpresaUseCase,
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

  // Dados da empresa com rascunho e versões (DEV-364). Gestor e leitor leem; só o gestor escreve (o leitor recebe 403).

  @Get('atual/empresa')
  @SomenteCliente()
  async empresaAtual(@Ctx() ctx: ContextoAcesso) {
    return this.dadosEmpresa.obter(ctx, ctx.exigirTenant());
  }

  @Patch('atual/empresa')
  @SomenteCliente()
  @Papeis('CLIENTE_GESTOR')
  async salvarEmpresaAtual(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(salvarRascunhoEmpresaSchema)) corpo: SalvarRascunhoEmpresaDto) {
    const { revisaoBase, ...patch } = corpo;
    return this.dadosEmpresa.salvar(ctx, ctx.exigirTenant(), { revisaoBase, patch });
  }

  @Post('atual/empresa/publish')
  @SomenteCliente()
  @Papeis('CLIENTE_GESTOR')
  async publicarEmpresaAtual(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(publicarEmpresaSchema)) corpo: PublicarEmpresaDto) {
    return this.dadosEmpresa.publicar(ctx, ctx.exigirTenant(), corpo);
  }

  @Post('atual/empresa/discard')
  @SomenteCliente()
  @Papeis('CLIENTE_GESTOR')
  async descartarEmpresaAtual(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(descartarEmpresaSchema)) corpo: DescartarEmpresaDto) {
    return this.dadosEmpresa.descartar(ctx, ctx.exigirTenant(), corpo);
  }

  @Get('atual/empresa/versions')
  @SomenteCliente()
  async versoesEmpresaAtual(@Ctx() ctx: ContextoAcesso) {
    return { itens: await this.dadosEmpresa.listarVersoes(ctx, ctx.exigirTenant()) };
  }

  // Antes de `versions/:numero`, para `compare` não ser lido como número.
  @Get('atual/empresa/versions/compare')
  @SomenteCliente()
  async compararEmpresaAtual(@Ctx() ctx: ContextoAcesso, @Query(new PipeZod(compararVersoesEmpresaSchema)) q: CompararVersoesEmpresaDto) {
    return this.dadosEmpresa.compararVersoes(ctx, ctx.exigirTenant(), q.a, q.b);
  }

  @Get('atual/empresa/versions/:numero')
  @SomenteCliente()
  async versaoEmpresaAtual(@Ctx() ctx: ContextoAcesso, @Param('numero', numero()) n: number) {
    return this.dadosEmpresa.obterVersao(ctx, ctx.exigirTenant(), n);
  }

  @Post('atual/empresa/versions/:numero/restore')
  @SomenteCliente()
  @Papeis('CLIENTE_GESTOR')
  async restaurarEmpresaAtual(@Ctx() ctx: ContextoAcesso, @Param('numero', numero()) n: number, @Body(new PipeZod(restaurarEmpresaSchema)) corpo: RestaurarEmpresaDto) {
    return this.dadosEmpresa.restaurar(ctx, ctx.exigirTenant(), n, corpo);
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

  /** Limite diário da leitura de imagem e PDF escaneado por IA. */
  @Patch(':id/limite-visao')
  @Papeis('MASTER')
  async limiteVisao(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', id()) tenantId: string,
    @Body(new PipeZod(alterarLimiteVisaoSchema)) corpo: { limitePaginasVisao: number },
  ) {
    return empresaParaUpp(await this.alterarLimiteVisao.executar(ctx, tenantId, corpo.limitePaginasVisao));
  }

  /** Nome interno da conta e produtos e serviços: cadastro da Upp, só o administrador (DEV-361, P13; dúvida fechada para a equipe). */
  @Patch(':id/dados')
  @Papeis('MASTER')
  async dados(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(alterarDadosSchema)) corpo: AlterarDadosDto) {
    return empresaParaUpp(await this.alterarDados.executar(ctx, tenantId, corpo));
  }

  // Dados da empresa com rascunho e versões (DEV-364): a Upp faz em qualquer empresa o mesmo que o gestor faz na dele.

  @Get(':id/empresa')
  @Papeis('MASTER', 'UPP')
  async empresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.dadosEmpresa.obter(ctx, tenantId);
  }

  @Patch(':id/empresa')
  @Papeis('MASTER', 'UPP')
  async salvarEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(salvarRascunhoEmpresaSchema)) corpo: SalvarRascunhoEmpresaDto) {
    const { revisaoBase, ...patch } = corpo;
    return this.dadosEmpresa.salvar(ctx, tenantId, { revisaoBase, patch });
  }

  @Post(':id/empresa/publish')
  @Papeis('MASTER', 'UPP')
  async publicarEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(publicarEmpresaSchema)) corpo: PublicarEmpresaDto) {
    return this.dadosEmpresa.publicar(ctx, tenantId, corpo);
  }

  @Post(':id/empresa/discard')
  @Papeis('MASTER', 'UPP')
  async descartarEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(descartarEmpresaSchema)) corpo: DescartarEmpresaDto) {
    return this.dadosEmpresa.descartar(ctx, tenantId, corpo);
  }

  @Get(':id/empresa/versions')
  @Papeis('MASTER', 'UPP')
  async versoesEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return { itens: await this.dadosEmpresa.listarVersoes(ctx, tenantId) };
  }

  @Get(':id/empresa/versions/compare')
  @Papeis('MASTER', 'UPP')
  async compararEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Query(new PipeZod(compararVersoesEmpresaSchema)) q: CompararVersoesEmpresaDto) {
    return this.dadosEmpresa.compararVersoes(ctx, tenantId, q.a, q.b);
  }

  @Get(':id/empresa/versions/:numero')
  @Papeis('MASTER', 'UPP')
  async versaoEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Param('numero', numero()) n: number) {
    return this.dadosEmpresa.obterVersao(ctx, tenantId, n);
  }

  @Post(':id/empresa/versions/:numero/restore')
  @Papeis('MASTER', 'UPP')
  async restaurarEmpresaDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Param('numero', numero()) n: number, @Body(new PipeZod(restaurarEmpresaSchema)) corpo: RestaurarEmpresaDto) {
    return this.dadosEmpresa.restaurar(ctx, tenantId, n, corpo);
  }
}
