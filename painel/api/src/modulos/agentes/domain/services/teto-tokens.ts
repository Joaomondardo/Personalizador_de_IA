import {
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_ANOTAR_CARD,
  HABILIDADE_ATUALIZAR_CONTATO,
  HABILIDADE_CONCLUIR,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_RESULTADO_CARD,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_TRANSFERIR_EQUIPE,
} from '../../../../compartilhado/domain/config-acoes';
import type { ConfigAgente } from '../config-agente';

// Aviso de teto de consumo (`ia.tetoTokens`) baixo demais. É uma ESTIMATIVA determinística, nunca bloqueia.
//
// O motor soma entrada + saída de TODAS as chamadas ao modelo de uma execução, e o prompt compilado vai de novo
// a cada chamada (cada uso de habilidade ou consulta à base é mais uma chamada). Logo, o mínimo para uma
// resposta é aproximadamente: (chamadas prováveis) × tokens do prompt + reserva para a saída. As chamadas prováveis são 2 mais as que cada
// habilidade de ação ligada costuma pedir (listar o que existe, agir), limitadas às 10 que o motor permite por mensagem.

/** Caracteres por token usados na estimativa (português). Conservador: a medição real foi ~4,0 (12.004 caracteres para ~2.984 tokens
 *  de entrada); usamos 3 para cobrir também as definições das habilidades, que o prompt compilado não inclui. */
export const CARACTERES_POR_TOKEN = 3;
/** Chamadas ao modelo consideradas por resposta sem habilidades de ação (a primeira e a que segue um uso de consulta). */
export const CHAMADAS_POR_RESPOSTA = 2;
/** Máximo de chamadas ao modelo por mensagem no motor (`MAX_CHAMADAS_MODELO`, motor/motor/domain/limites.py). */
export const MAX_CHAMADAS_MOTOR = 10;
/** Chamadas a mais que cada habilidade de ação ligada costuma exigir (consultar ids, agir). Consultas (base, contato) já cabem nas 2 de base. */
export const CHAMADAS_EXTRAS_POR_HABILIDADE: Readonly<Record<string, number>> = {
  [HABILIDADE_TRANSFERIR_EQUIPE]: 2,
  [HABILIDADE_TRANSFERIR_ATENDENTE]: 2,
  [HABILIDADE_CRIAR_CARD]: 3,
  [HABILIDADE_ALTERAR_CARD]: 1,
  [HABILIDADE_ANOTAR_CARD]: 1,
  [HABILIDADE_RESULTADO_CARD]: 2,
  [HABILIDADE_ATUALIZAR_CONTATO]: 2,
  [HABILIDADE_CONCLUIR]: 1,
};

export function chamadasExtrasDasHabilidades(config: ConfigAgente): number {
  const ativas = new Set(config.habilidades?.ativas ?? []);
  let extras = 0;
  for (const [habilidade, n] of Object.entries(CHAMADAS_EXTRAS_POR_HABILIDADE)) if (ativas.has(habilidade)) extras += n;
  return extras;
}

export function chamadasPorResposta(config: ConfigAgente): number {
  return Math.min(MAX_CHAMADAS_MOTOR, CHAMADAS_POR_RESPOSTA + chamadasExtrasDasHabilidades(config));
}
/** Reserva de saída quando não há limite de tokens da resposta ativo. */
export const RESERVA_SAIDA_PADRAO = 1000;

/** Aproximação antiga (caracteres / 3), mantida só como reserva quando não há estimativa por tokenizador. A estimativa por mensagem está em `estimativa-consumo.ts`. */
export function estimarTokensDoPrompt(caracteres: number): number {
  return Math.ceil(Math.max(0, caracteres) / CARACTERES_POR_TOKEN);
}

function reservaDeSaida(config: ConfigAgente): number {
  const l = config.formatacao?.limiteTokens;
  return l?.ativo && Number.isInteger(l.valor) && l.valor > 0 ? l.valor : RESERVA_SAIDA_PADRAO;
}

export function minimoTetoTokens(config: ConfigAgente, promptCaracteres: number): { tokensDoPrompt: number; minimo: number } {
  const tokensDoPrompt = estimarTokensDoPrompt(promptCaracteres);
  return { tokensDoPrompt, minimo: chamadasPorResposta(config) * tokensDoPrompt + reservaDeSaida(config) };
}

const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/**
 * `null` quando não há o que avisar (teto desligado ou suficiente). Com `estimativa` (tokenizador real, leitura "com ações"), ela vale no lugar
 * da conta por caracteres.
 */
export function avisoTetoTokensBaixo(config: ConfigAgente, promptCaracteres: number, estimativa?: { tokensDoPrompt: number; minimo: number }): string | null {
  const teto = config.ia.tetoTokens;
  if (!teto?.ativo) return null;
  const { tokensDoPrompt, minimo } = estimativa ?? minimoTetoTokens(config, promptCaracteres);
  if (teto.valor >= minimo) return null;
  const sugerido = Math.ceil(minimo / 1000) * 1000;
  const aproximado = Math.round(tokensDoPrompt / 100) * 100;
  const explicacao =
    chamadasExtrasDasHabilidades(config) > 0
      ? ' Com as habilidades ligadas, uma resposta pode exigir várias consultas e ações, e as instruções do agente contam de novo a cada uma.'
      : '';
  return `O teto de consumo (${milhar(teto.valor)} tokens) é baixo para este agente: só as instruções dele usam cerca de ${milhar(aproximado)} tokens por consulta ao modelo.${explicacao} Aumente para pelo menos ${milhar(sugerido)} ou desligue o teto, senão o agente pode não conseguir responder.`;
}
