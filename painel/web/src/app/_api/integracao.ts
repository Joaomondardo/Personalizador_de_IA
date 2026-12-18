// Integracao da conta cliente: so o token do Uppchannel. O valor nunca volta da API (so os 4 ultimos caracteres).
import { api } from '@/lib/api';

export interface IntegracaoCliente {
  uppchannel: { configurada: boolean; tokenFinal: string | null };
}

export const integracaoApi = {
  obter: (sinal?: AbortSignal) => api.get<IntegracaoCliente>('/tenant/integration', { sinal }),
  /** `uppchannelToken: null` remove o token. */
  gravar: (corpo: { uppchannelToken: string | null }) => api.put<IntegracaoCliente>('/tenant/integration', corpo),
};
