import { Controller, Get } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { ListarEnviosSimuladosUseCase } from '../../application/use-cases/listar-envios-simulados.use-case';

@Controller('simulador')
@SomenteCliente()
@Papeis('CLIENTE_GESTOR')
export class SimuladorController {
  constructor(private readonly listar: ListarEnviosSimuladosUseCase) {}

  @Get('envios')
  envios(@Ctx() ctx: ContextoAcesso) {
    return this.listar.executar(ctx);
  }
}
