/** Tipos de job da cadeia de atendimento que a troca do webhook pode cancelar (o agente só os conhece pelo nome). */
const TIPO_PROCESSAR = 'atendimento.processar_mensagem';
const TIPO_RESPONDER = 'atendimento.responder_mensagem';
const TIPO_ENVIO = 'canais.enviar_mensagem';

/** Contagem do que foi cancelado, por etapa da cadeia. Só números: vai para a auditoria e para a resposta. */
export interface CanceladosPorEtapa {
  processar: number;
  responder: number;
  envio: number;
  /** Jobs de qualquer outro tipo (hoje nenhum); só aparece quando maior que zero. */
  outros?: number;
}

export function agruparCancelados(porTipo: Record<string, number>): CanceladosPorEtapa {
  const processar = porTipo[TIPO_PROCESSAR] ?? 0;
  const responder = porTipo[TIPO_RESPONDER] ?? 0;
  const envio = porTipo[TIPO_ENVIO] ?? 0;
  const outros = Object.values(porTipo).reduce((soma, n) => soma + n, 0) - processar - responder - envio;
  return { processar, responder, envio, ...(outros > 0 ? { outros } : {}) };
}
