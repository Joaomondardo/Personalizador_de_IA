/**
 * Regra ÚNICA da mensagem de problemas (o que o contato recebe quando o agente falha). Quem decide o texto, no atendimento real e no chat
 * de teste do painel, chama `escolherMensagemDeProblema`: a regra não é copiada em outro lugar.
 */

/** De onde veio o texto da mensagem de problemas: da versão/rascunho do agente, do modelo do agente ou o texto fixo. */
export type OrigemTextoProblema = 'agente' | 'padrao_do_modelo' | 'texto_fixo';

/**
 * PROPOSTA (texto para a Upp ajustar): último recurso quando a mensagem do agente e a do modelo do agente estão vazias.
 * Curto e neutro: não promete retorno de uma pessoa nem prazo, porque nada garante que haverá.
 */
export const MENSAGEM_PROBLEMA_FIXA = 'Desculpe, não consegui responder agora. Pode tentar de novo em alguns minutos?';

export interface MensagemDeProblemaEscolhida {
  texto: string;
  origem: OrigemTextoProblema;
}

/**
 * PROPOSTA de regra (a Upp ajusta). A mensagem do agente vale exatamente como está. Vazia ou só com espaços (agente publicado antes do
 * PR #50), vale o texto padrão atual do modelo do agente; sem ele, o texto fixo. Nunca fica sem nada: antes, a mensagem vazia fazia o
 * contato não receber resposta nenhuma quando o agente falhava.
 */
export function escolherMensagemDeProblema(mensagemDoAgente: string, padraoDoModelo?: string | null): MensagemDeProblemaEscolhida {
  if (mensagemDoAgente.trim()) return { texto: mensagemDoAgente, origem: 'agente' };
  const padrao = (padraoDoModelo ?? '').trim();
  if (padrao) return { texto: padrao, origem: 'padrao_do_modelo' };
  return { texto: MENSAGEM_PROBLEMA_FIXA, origem: 'texto_fixo' };
}

/** Texto padrão de mensagem de problema do modelo (`perfil.padroes.problemas.mensagem`), sem espaços nas pontas; `null` se não há texto. */
export function problemaPadraoDosPadroes(padroes: unknown): string | null {
  if (!padroes || typeof padroes !== 'object') return null;
  const problemas = (padroes as Record<string, unknown>).problemas;
  const texto = problemas && typeof problemas === 'object' ? (problemas as Record<string, unknown>).mensagem : null;
  return typeof texto === 'string' && texto.trim() ? texto.trim() : null;
}
