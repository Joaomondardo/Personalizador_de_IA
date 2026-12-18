// Webhook por agente (a Upp gerencia tudo; o gestor da empresa gera e troca o do proprio agente). docs/arquitetura-visao-cliente.md, secoes 6 e 8.
import { api } from '@/lib/api';
import { CANAL_UPPCHANNEL } from './canal';

export type CanalWebhook = typeof CANAL_UPPCHANNEL | 'simulado';

export interface AgenteWebhook {
  agenteId: string;
  nome: string;
  status: string;
  canalTipo: string;
  webhookConfigurado: boolean;
  /** Caminho do webhook, ex.: /webhooks/agent/<uuid>. Sem host: quem monta o endereco completo e a Upp. */
  caminho: string | null;
  geradoEm: string | null;
}

/** Resposta da geracao/troca. Nao ha segredo: o caminho e o unico dado que protege o webhook. */
export interface WebhookGerado {
  caminho: string;
  /** Mensagens que aguardavam resposta e foram canceladas na troca (so quando pedido). */
  filaCancelada?: number;
}

/** Fila do agente: mensagens esperando resposta e em resposta agora. */
export interface FilaWebhook {
  pendentes: number;
  emExecucao: number;
  maisAntigaEm: string | null;
}

/** Visao do cliente (so leitura): `GET /agents/:id/webhook`. */
export interface WebhookDoAgente {
  configurado: boolean;
  caminho: string | null;
  geradoEm: string | null;
  canalTipo: string;
}

interface ItemBruto extends Omit<AgenteWebhook, 'agenteId'> {
  agenteId?: string;
  /** A secao 5.2 do documento chama de `id`; a 8 de `agenteId`. Aceita os dois. */
  id?: string;
}

export const webhooksApi = {
  listar: async (tenantId: string, sinal?: AbortSignal): Promise<{ itens: AgenteWebhook[] }> => {
    const r = await api.get<{ itens: ItemBruto[] }>(`/tenants/${tenantId}/agent-webhooks`, { sinal });
    return { itens: r.itens.map((i) => ({ ...i, agenteId: i.agenteId ?? i.id ?? '', caminho: i.caminho ?? null, geradoEm: i.geradoEm ?? null })) };
  },
  gerar: (tenantId: string, agenteId: string, corpo: { canalTipo?: CanalWebhook; cancelarFila?: boolean } = {}) =>
    api.post<WebhookGerado>(`/tenants/${tenantId}/agents/${agenteId}/webhook`, corpo),
  revogar: (tenantId: string, agenteId: string, cancelarFila = false) =>
    api.delete<void>(`/tenants/${tenantId}/agents/${agenteId}/webhook`, { consulta: { cancelarFila } }),
  fila: (tenantId: string, agenteId: string, sinal?: AbortSignal) => api.get<FilaWebhook>(`/tenants/${tenantId}/agents/${agenteId}/webhook/fila`, { sinal }),
  /** Visao do cliente: endereco do webhook do proprio agente (403 sem permissao). */
  /** Visao do cliente (gestor): gera o webhook do proprio agente ou troca o caminho. A empresa vem da sessao. */
  gerarDoAgente: (agenteId: string, corpo: { cancelarFila?: boolean } = {}) => api.post<WebhookGerado>(`/agents/${agenteId}/webhook`, corpo),
  filaDoAgente: (agenteId: string, sinal?: AbortSignal) => api.get<FilaWebhook>(`/agents/${agenteId}/webhook/fila`, { sinal }),
  doAgente: (agenteId: string, sinal?: AbortSignal) => api.get<WebhookDoAgente>(`/agents/${agenteId}/webhook`, { sinal }),
};
