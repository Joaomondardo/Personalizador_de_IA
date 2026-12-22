import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { DadosNumeros, PedidoNumeros } from '../../domain/leitura';

export type { DadosNumeros, PedidoNumeros } from '../../domain/leitura';

/** Leitura dos números do atendimento já copiados do Uppchannel. Quem chama confere ANTES se a pessoa pode vê-los. */
export interface NumerosAtendimentoApi {
  /** Só lê as tabelas (e os nomes, no canal). Lança se o banco falhar: nunca devolve zero no lugar do que não leu. */
  ler(ctx: ContextoAcesso, pedido: PedidoNumeros): Promise<DadosNumeros>;
}
export const NumerosAtendimentoApi = Symbol('NumerosAtendimentoApi');
