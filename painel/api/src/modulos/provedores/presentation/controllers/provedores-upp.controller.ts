import { Controller, Get, Inject, Param } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ConsultarProvedoresUseCase } from '../../application/use-cases/consultar-provedores.use-case';

/**
 * Provedores e modelos que o editor de UMA empresa oferece, para a Upp (DEV-361): os da empresa e os da Upp. Sem
 * credencial. Só o administrador: a equipe não vê provedores (P13). PENDENTE: abrir esta lista à equipe quando ela puder trocar o modelo do agente.
 */
@Controller('tenants/:id/providers')
@Papeis('MASTER')
export class ProvedoresUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly consultas: ConsultarProvedoresUseCase,
  ) {}

  @Get('disponiveis')
  async disponiveis(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(z.string().uuid())) id: string) {
    return { itens: await this.consultas.listarDisponiveis(await this.empresas.contextoDaEmpresa(ctx, id)) };
  }
}
