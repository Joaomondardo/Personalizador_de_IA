import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { RevogarSessoesUseCase } from '../../application/use-cases/revogar-sessoes.use-case';
import { idSchema } from '../schemas/acesso.schema';

@Controller('tenants')
export class SessoesController {
  constructor(private readonly revogar: RevogarSessoesUseCase) {}

  /** Só o administrador: encerra as sessões da empresa (cookies anteriores a agora deixam de valer). */
  @Post(':id/sessions/revoke')
  @Papeis('MASTER')
  @HttpCode(204)
  async revogarSessoes(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) tenantId: string): Promise<void> {
    await this.revogar.executar(ctx, tenantId);
  }
}
