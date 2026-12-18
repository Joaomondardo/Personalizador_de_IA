import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

/** Leitura da configuração global do webhook (tabela `settings`). */
export interface ConfigWebhookRepositorio {
  /** Valor cru de `webhook.teto_por_minuto_empresa` (ou `null` sem a linha). Quem chama valida. */
  tetoPorMinutoEmpresa(ctx: ContextoAcesso): Promise<unknown>;
}

export const CONFIG_WEBHOOK = Symbol('ConfigWebhookRepositorio');
