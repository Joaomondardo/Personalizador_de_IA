import { Controller, Get } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { ConsultarProvedoresUseCase } from '../../application/use-cases/consultar-provedores.use-case';

/** Para o editor do cliente (empresa + Upp). A conta Upp recebe 403. Sem credencial. */
@Controller('providers')
@SomenteCliente()
export class ProvedoresDisponiveisController {
  constructor(private readonly consultas: ConsultarProvedoresUseCase) {}

  @Get('disponiveis')
  async disponiveis(@Ctx() ctx: ContextoAcesso) {
    return { itens: await this.consultas.listarDisponiveis(ctx) };
  }
}
