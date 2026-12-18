// Eventos em tempo real (SSE) de GET /api/eventos: o painel nunca faz polling para estados que
// a API publica como evento (docs/architecture.md, seção 8).

export type NomeEventoTempoReal = 'item.status' | 'teste.respondido' | 'agente.alerta_base';

/** O formato de cada payload é definido pelo módulo que emite o evento. */
export type DadosEvento = Record<string, unknown>;

export type Ouvintes = Partial<Record<NomeEventoTempoReal, (dados: DadosEvento) => void>>;

export interface OpcoesTempoReal {
  /** Chamado quando a conexão cai; o EventSource reconecta sozinho. */
  aoPerderConexao?: () => void;
  aoReconectar?: () => void;
}

/** Abre a conexão e devolve a função que a fecha (chame no cleanup do efeito). */
export function abrirTempoReal(ouvintes: Ouvintes, opcoes: OpcoesTempoReal = {}): () => void {
  const fonte = new EventSource('/api/eventos', { withCredentials: true });
  let caiu = false;

  for (const [nome, ouvinte] of Object.entries(ouvintes) as Array<[NomeEventoTempoReal, (d: DadosEvento) => void]>) {
    fonte.addEventListener(nome, (evento) => {
      try {
        ouvinte(JSON.parse((evento as MessageEvent<string>).data) as DadosEvento);
      } catch {
        // Quadro malformado: ignora, o próximo evento segue normal.
      }
    });
  }
  fonte.onerror = () => {
    caiu = true;
    opcoes.aoPerderConexao?.();
  };
  fonte.onopen = () => {
    if (caiu) opcoes.aoReconectar?.();
    caiu = false;
  };
  return () => fonte.close();
}
