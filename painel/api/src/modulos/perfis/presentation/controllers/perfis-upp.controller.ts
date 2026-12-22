import { Controller, Get, Inject, Param } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ListarPerfisUseCase } from '../../application/use-cases/listar-perfis.use-case';

/** O catálogo de UMA empresa, para a equipe Upp (DEV-361). `GET /profiles` devolve à Upp todos os modelos e não muda. */
@Controller('tenants/:id/profiles')
@Papeis('MASTER', 'UPP')
export class PerfisUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly perfis: ListarPerfisUseCase,
  ) {}

  @Get()
  async catalogo(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(z.string().uuid())) id: string) {
    return { itens: await this.perfis.daEmpresa(await this.empresas.contextoDaEmpresa(ctx, id)) };
  }
}
