import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { FalhasMensagemUseCase } from '../../application/use-cases/falhas-mensagem.use-case';
import { LIMITE_LISTA_FALHAS_MAXIMO, MAX_LOTE_REPROCESSO, STATUS_FALHA } from '../../domain/falha-mensagem';

const idSchema = z.string().uuid();

export const listarFalhasSchema = z
  .object({
    agenteId: idSchema.optional(),
    status: z.enum(STATUS_FALHA).optional(),
    limite: z.coerce.number().int().min(1).max(LIMITE_LISTA_FALHAS_MAXIMO).optional(),
    cursor: z.string().min(1).max(300).optional(),
  })
  .strict();

export const reprocessarLoteSchema = z.object({ ids: z.array(idSchema).min(1).max(MAX_LOTE_REPROCESSO) }).strict();

/** Falhas de mensagem guardadas para reprocesso: só a conta Upp (MASTER). Nada aqui devolve texto, nome ou telefone do contato. */
@Controller('tenants/:id/failed-messages')
@Papeis('MASTER')
export class FalhasMensagemController {
  constructor(private readonly falhas: FalhasMensagemUseCase) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Query(new PipeZod(listarFalhasSchema)) consulta: z.infer<typeof listarFalhasSchema>,
  ) {
    return this.falhas.listar(ctx, tenantId, {
      ...(consulta.agenteId ? { agenteId: consulta.agenteId } : {}),
      ...(consulta.status ? { status: consulta.status } : {}),
      ...(consulta.limite ? { limite: consulta.limite } : {}),
      ...(consulta.cursor ? { cursor: consulta.cursor } : {}),
    });
  }

  /** Antes de `:falhaId/reprocess`: o lote tem corpo e não leva id na rota. */
  @Post('reprocess')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  reprocessarLote(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Body(new PipeZod(reprocessarLoteSchema)) corpo: z.infer<typeof reprocessarLoteSchema>,
  ) {
    return this.falhas.reprocessarLote(ctx, tenantId, corpo.ids);
  }

  @Post(':falhaId/reprocess')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  reprocessar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Param('falhaId', new PipeZod(idSchema)) falhaId: string,
  ) {
    return this.falhas.reprocessar(ctx, tenantId, falhaId);
  }

  @Post(':falhaId/discard')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async descartar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Param('falhaId', new PipeZod(idSchema)) falhaId: string,
  ): Promise<void> {
    await this.falhas.descartar(ctx, tenantId, falhaId);
  }
}
