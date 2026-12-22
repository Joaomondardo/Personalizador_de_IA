import { Controller, Header, HttpCode, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { TestarLigacaoUseCase } from '../../application/use-cases/testar-ligacao.use-case';

/** Botão "Testar ligação" da tela Integração. Sem corpo: a empresa vem da sessão. O resto de `/tenant/integration` é do módulo de empresas. */
@Controller('tenant/integration')
@SomenteCliente()
@Papeis('CLIENTE_GESTOR')
export class TestarLigacaoController {
  constructor(private readonly ligacao: TestarLigacaoUseCase) {}

  @Post('test')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  testar(@Ctx() ctx: ContextoAcesso) {
    return this.ligacao.executar(ctx);
  }
}
