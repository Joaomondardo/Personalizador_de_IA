import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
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

  // ---- só a Upp ----

  @Get(':id/produtos-na-base')
  @Papeis('MASTER', 'UPP')
  estadoDe(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.consultar.executar(ctx.paraTenant(tenantId));
  }

  @Get(':id/produtos-na-base/previa-corte')
  @Papeis('MASTER', 'UPP')
  previaCorte(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.corte.previa(ctx, tenantId);
  }

  @Post(':id/produtos-na-base/copiar')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  copiarProdutos(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.copiar.executar(ctx, tenantId);
  }

  @Post(':id/produtos-na-base/cortar')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  cortarProdutos(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string, @Body(new PipeZod(cortarSchema)) corpo: CortarDto) {
    return this.corte.cortar(ctx, tenantId, corpo.assinatura);
  }

  @Post(':id/produtos-na-base/reverter')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  reverterProdutos(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.reverter.executar(ctx, tenantId);
  }

  @Post(':id/produtos-na-base/descartar')
  @HttpCode(200)
  @Papeis('MASTER', 'UPP')
  descartarCopia(@Ctx() ctx: ContextoAcesso, @Param('id', id()) tenantId: string) {
    return this.descartar.executar(ctx, tenantId);
  }
}
