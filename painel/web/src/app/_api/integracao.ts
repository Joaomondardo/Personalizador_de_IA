// Integracao da conta cliente: so o token do Uppchannel. O valor nunca volta da API (so os 4 ultimos caracteres).
import { api } from '@/lib/api';
import { empresasApi } from './empresas';

export interface IntegracaoCliente {
  uppchannel: { configurada: boolean; tokenFinal: string | null };
}

export const integracaoApi = {
  obter: (sinal?: AbortSignal) => api.get<IntegracaoCliente>('/tenant/integration', { sinal }),
  /** `uppchannelToken: null` remove o token. */
  gravar: (corpo: { uppchannelToken: string | null }) => api.put<IntegracaoCliente>('/tenant/integration', corpo),
};

/** A empresa ainda não guardou o token do Uppchannel. A Upp só sabe se ele existe (`semTokenUppchannelDe`). */
export const semTokenUppchannel = async (sinal?: AbortSignal) => !(await integracaoApi.obter(sinal)).uppchannel.configurada;
export const semTokenUppchannelDe = async (tenantId: string, sinal?: AbortSignal) => !(await empresasApi.obter(tenantId, sinal)).integracao.uppchannelConfigurada;
