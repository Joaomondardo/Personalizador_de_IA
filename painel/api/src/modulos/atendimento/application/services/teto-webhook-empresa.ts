import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { normalizarTetoEmpresa, type ResultadoTeto, TETO_WEBHOOK_EMPRESA_PADRAO, TetoPorEmpresa } from '../../domain/services/teto-por-empresa';
import { CONFIG_WEBHOOK, type ConfigWebhookRepositorio } from '../ports/config-webhook.port';

/** Vida do valor lido do setting: o hot path do webhook não vai ao banco a cada chamada. */
export const CACHE_TETO_MS = 30_000;

/**
 * Teto de mensagens aceitas por minuto por empresa, somando todos os webhooks de agente dela, qualquer que seja o IP.
 * Contador em memória (ver `TetoPorEmpresa`); o valor vem de `settings.webhook.teto_por_minuto_empresa` com cache curto.
 */
@Injectable()
export class TetoWebhookEmpresa {
  private readonly logger = new Logger('Atendimento');
  private readonly contador = new TetoPorEmpresa();
  private limite = TETO_WEBHOOK_EMPRESA_PADRAO;
  private lidoEm = -Infinity;

  constructor(@Inject(CONFIG_WEBHOOK) private readonly config: ConfigWebhookRepositorio) {}

  /** Conta uma mensagem que seria aceita. `limite` volta junto para a auditoria. */
  async consumir(ctx: ContextoAcesso, tenantId: string): Promise<ResultadoTeto & { limite: number }> {
    const limite = await this.limiteAtual(ctx);
    return { ...this.contador.consumir(tenantId, limite), limite };
  }

  /** Força a próxima chamada a reler o setting (usado quando o valor acabou de mudar e nos testes). */
  invalidarCache(): void {
    this.lidoEm = -Infinity;
  }

  private async limiteAtual(ctx: ContextoAcesso): Promise<number> {
    const agora = Date.now();
    if (agora - this.lidoEm < CACHE_TETO_MS) return this.limite;
    try {
      this.limite = normalizarTetoEmpresa(await this.config.tetoPorMinutoEmpresa(ctx));
    } catch (erro) {
      // Falha ao ler o setting não derruba o webhook: vale o último valor conhecido (ou 300) até a próxima leitura.
      this.logger.error('Não foi possível ler o teto do webhook por empresa.', erro instanceof Error ? erro.message : String(erro));
    }
    this.lidoEm = agora;
    return this.limite;
  }
}
