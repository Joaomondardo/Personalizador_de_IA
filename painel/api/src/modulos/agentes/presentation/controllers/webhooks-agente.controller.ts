import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { TIPOS_CANAL } from '../../domain/registros';
import { WebhooksAgenteUseCase } from '../../application/use-cases/webhooks-agente.use-case';

const idSchema = z.string().uuid();
/** Na query string o booleano chega como texto. */
export const revogarWebhookQuerySchema = z.object({ cancelarFila: z.enum(['true', 'false']).optional() }).strict();
export const gerarWebhookSchema = z
  .object({
    canalTipo: z.enum(TIPOS_CANAL).optional(),
    /** Cancela os jobs pendentes do agente na mesma operação (a tela traz marcado; na API o padrão é não cancelar). */
    cancelarFila: z.boolean().optional(),
  })
  .strict();

/** Webhook por agente, gerido só pela conta Upp (não leva `@SomenteCliente`: é rota da Upp sobre uma empresa). */
@Controller('tenants/:id')
@Papeis('MASTER')
export class WebhooksAgenteController {
  constructor(private readonly webhooks: WebhooksAgenteUseCase) {}

  /** Devolve o caminho de cada webhook (a única credencial): nunca em cache. */
  @Get('agent-webhooks')
  @Header('Cache-Control', 'no-store')
  async listar(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) tenantId: string) {
    return { itens: await this.webhooks.listar(ctx, tenantId) };
  }

  /** Gera o webhook ou, se já existe, troca o caminho (o anterior deixa de valer). O caminho é a credencial: nunca em cache. */
  @Post('agents/:agentId/webhook')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  gerar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Param('agentId', new PipeZod(idSchema)) agenteId: string,
    @Body(new PipeZod(gerarWebhookSchema)) corpo: z.infer<typeof gerarWebhookSchema>,
  ) {
    return this.webhooks.gerar(ctx, tenantId, agenteId, {
      ...(corpo.canalTipo ? { canalTipo: corpo.canalTipo } : {}),
      ...(corpo.cancelarFila !== undefined ? { cancelarFila: corpo.cancelarFila } : {}),
    });
  }

  @Delete('agents/:agentId/webhook')
  @HttpCode(204)
  async revogar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Param('agentId', new PipeZod(idSchema)) agenteId: string,
    @Query(new PipeZod(revogarWebhookQuerySchema)) consulta: z.infer<typeof revogarWebhookQuerySchema>,
  ): Promise<void> {
    await this.webhooks.revogar(ctx, tenantId, agenteId, { cancelarFila: consulta.cancelarFila === 'true' });
  }

  /** Quanto ainda espera na fila do agente (para a tela perguntar se cancela antes de trocar o caminho). */
  @Get('agents/:agentId/webhook/fila')
  @Header('Cache-Control', 'no-store')
  filaDoWebhook(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', new PipeZod(idSchema)) tenantId: string,
    @Param('agentId', new PipeZod(idSchema)) agenteId: string,
  ) {
    return this.webhooks.resumoDaFila(ctx, tenantId, agenteId);
  }
}
