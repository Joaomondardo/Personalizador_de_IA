// Modo do ambiente (Upp): GET /ambiente. A tela "Ambiente" saiu da v2; a leitura do modo fica para a aba de webhooks.
import { http } from './agentes-http';

export type ModoAmbiente = 'demonstracao' | 'producao';

export const ambienteApi = {
  /** Modo do ambiente (so conta Upp). Qualquer falha ou campo ausente devolve null. */
  modoDoAmbiente: async (sinal?: AbortSignal): Promise<ModoAmbiente | null> => {
    try {
      const m = await http.get<{ modo?: string }>('/ambiente', sinal);
      return m.modo === 'demonstracao' || m.modo === 'producao' ? m.modo : null;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      return null;
    }
  },
};
