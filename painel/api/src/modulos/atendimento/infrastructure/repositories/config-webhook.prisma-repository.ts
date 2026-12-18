import { Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { PrismaService } from '../../../../compartilhado/infrastructure/prisma.service';
import type { ConfigWebhookRepositorio } from '../../application/ports/config-webhook.port';
import { CHAVE_TETO_WEBHOOK_EMPRESA } from '../../domain/services/teto-por-empresa';

@Injectable()
export class ConfigWebhookPrismaRepository implements ConfigWebhookRepositorio {
  constructor(private readonly prisma: PrismaService) {}

  async tetoPorMinutoEmpresa(ctx: ContextoAcesso): Promise<unknown> {
    // Dentro de executar(ctx): com RLS em settings, a leitura fora do contexto voltaria vazia e cairia sempre no padrão.
    const s = await this.prisma.executar(ctx, undefined, (tx) => tx.setting.findUnique({ where: { chave: CHAVE_TETO_WEBHOOK_EMPRESA } }));
    return s?.valor ?? null;
  }
}
