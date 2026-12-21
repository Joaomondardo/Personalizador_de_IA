import { Controller, Get, Inject, Param } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { HabilidadesDaEmpresaUseCase } from '../../application/use-cases/habilidades-da-empresa.use-case';

/** Habilidades de UMA empresa, com o que ela ligou e desligou, para a equipe Upp (DEV-361). Só leitura: quem liga e desliga é o gestor. */
@Controller('tenants/:id/skills')
@Papeis('MASTER', 'UPP')
export class HabilidadesUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly casos: HabilidadesDaEmpresaUseCase,
  ) {}

  @Get()
  async listar(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(z.string().uuid())) id: string) {
    return { itens: await this.casos.listar(await this.empresas.contextoDaEmpresa(ctx, id)) };
  }
}
