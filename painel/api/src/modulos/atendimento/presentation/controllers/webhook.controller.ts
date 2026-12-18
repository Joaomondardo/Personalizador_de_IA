import { Controller, HttpCode, HttpException, HttpStatus, Inject, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { CtxSistema, Publico } from '../../../../compartilhado/http/decorators';
import { AtendimentoApi } from '../../application/api/atendimento.api';

/**
 * Webhook público por agente (sem cookie): `POST /webhooks/agent/:webhookId`. Não há segredo nem cabeçalho de
 * autenticação: o `webhookId` (uuid aleatório) é a credencial. Responde 202 sem detalhes; webhook inexistente,
 * revogado ou inativo dá 401 genérico.
 * Balde `publico` por IP + webhookId (300/min) e `webhookIp` por IP (1200/min). Além disso, teto por empresa (todos os agentes,
 * qualquer IP; setting `webhook.teto_por_minuto_empresa`, padrão 300/min): 429 com Retry-After.
 */
@Controller('webhooks')
@Publico()
export class WebhookController {
  constructor(@Inject(AtendimentoApi) private readonly atendimento: AtendimentoApi) {}

  @Post('agent/:webhookId')
  @HttpCode(202)
  @Throttle({ publico: { limit: 300, ttl: 60_000 } })
  async receber(@CtxSistema() ctx: ContextoAcesso, @Param('webhookId') webhookId: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const r = await this.atendimento.receberWebhook(ctx, webhookId, {
      headers: req.headers,
      corpo: req.body,
      // Corpo exato recebido (`configurarCorpo`, só em /webhooks/*): reservado para uma verificação de assinatura futura (hoje nenhuma lê).
      corpoBruto: (req as Request & { rawBody?: Buffer }).rawBody ?? null,
    });
    if (r.aceito) return { aceito: true };
    if (r.motivo === 'PAYLOAD_INVALIDO') throw new ErroValidacao('O evento recebido não tem o formato esperado.');
    // Teto por empresa: 429 idêntico ao do limitador de taxa (o filtro traduz HttpException 429 em `MUITAS_REQUISICOES`, sem nada sobre
    // a empresa); só o cabeçalho Retry-After diz quando tentar de novo.
    if (r.motivo === 'TETO_EMPRESA') {
      res.setHeader('Retry-After', String(r.aguardarSegundos ?? 60));
      throw new HttpException('Too Many Requests', HttpStatus.TOO_MANY_REQUESTS);
    }
    throw new ErroAplicacao('NAO_AUTORIZADO', 'Requisição não autorizada.', 401);
  }
}
