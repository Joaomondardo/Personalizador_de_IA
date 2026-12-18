/** Evento de domínio. Emitido só depois do commit; não cria dependência entre módulos. */
export interface EventoDominio {
  /** Nome pontuado, ex.: `item.status`, `conhecimento.base_revisada`. */
  readonly nome: string;
  /** Empresa dona do evento; `null` para eventos globais. */
  readonly tenantId: string | null;
  /** Quando preenchido, o evento é entregue em tempo real só a esse usuário. */
  readonly usuarioId?: string | null;
  readonly dados: Readonly<Record<string, unknown>>;
}

/** Eventos que o hub SSE (`GET /eventos`) entrega ao navegador. */
export const NOMES_EVENTOS_TEMPO_REAL = ['item.status', 'teste.respondido', 'agente.alerta_base'] as const;
export type NomeEventoTempoReal = (typeof NOMES_EVENTOS_TEMPO_REAL)[number];

/**
 * Eventos internos de sessão (não vão ao navegador). `sessao.invalidada` traz `dados.tenantId` (sessões de uma conta
 * encerradas pela Upp) ou só `dados.usuarioId` (revogação de uma pessoa MASTER, com `tenantId` nulo): o hub SSE fecha as conexões correspondentes.
 */
export const EVENTO_SESSAO_INVALIDADA = 'sessao.invalidada';
