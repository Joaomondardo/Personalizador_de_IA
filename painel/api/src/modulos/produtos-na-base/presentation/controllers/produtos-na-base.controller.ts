import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ConsultarProdutosNaBaseUseCase } from '../../application/use-cases/consultar-produtos-na-base.use-case';
import { CopiarProdutosUseCase } from '../../application/use-cases/copiar-produtos.use-case';
import { CortarProdutosUseCase } from '../../application/use-cases/cortar-produtos.use-case';
import { DescartarCopiaUseCase } from '../../application/use-cases/descartar-copia.use-case';
import { ReverterProdutosUseCase } from '../../application/use-cases/reverter-produtos.use-case';
import { cortarSchema, type CortarDto, idEmpresaSchema } from '../schemas/produtos-na-base.schema';

const id = () => new PipeZod(idEmpresaSchema);

// Atenção à ordem: a rota `tenants/atual/...` precisa vir antes de `tenants/:id/...`.
@Controller('tenants')
export class ProdutosNaBaseController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly consultar: ConsultarProdutosNaBaseUseCase,
    private readonly copiar: CopiarProdutosUseCase,
    private readonly corte: CortarProdutosUseCase,
    private readonly reverter: ReverterProdutosUseCase,
    private readonly descartar: DescartarCopiaUseCase,
  ) {}

  @Get('atual/produtos-na-base')
  @SomenteCliente()
  estadoAtual(@Ctx() ctx: ContextoAcesso) {
    return this.consultar.executar(ctx);
  }

  // ---- só a Upp: `contextoDaEmpresa` recusa a conta Upp e empresa inexistente (404) ----

  @Get(':id/produtos-na-base')
  @Papeis('MASTER', 'UPP')
  async estadoDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.consultar.executar(await this.empresas.contextoDaEmpresa(ctx, tenantId));
  }

  @Get(':id/produtos-na-base/previa-corte')
  @Papeis('MASTER', 'UPP')
  async previaCorte(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.corte.previa(await this.empresas.contextoDaEmpresa(ctx, tenantId), tenantId);
  }

  @Post(':id/produtos-na-base/copiar')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  async copiarProdutos(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.copiar.executar(await this.empresas.contextoDaEmpresa(ctx, tenantId), tenantId);
  }

  @Post(':id/produtos-na-base/cortar')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  async cortarProdutos(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(cortarSchema)) corpo: CortarDto) {
    return this.corte.cortar(await this.empresas.contextoDaEmpresa(ctx, tenantId), tenantId, corpo.assinatura);
  }

  @Post(':id/produtos-na-base/reverter')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  async reverterProdutos(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    await this.empresas.contextoDaEmpresa(ctx, tenantId);
    return this.reverter.executar(ctx, tenantId); // precisa do escopo global: grava no cadastro
  }

  @Post(':id/produtos-na-base/descartar')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  async descartarCopia(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.descartar.executar(await this.empresas.contextoDaEmpresa(ctx, tenantId), tenantId);
  }
}
