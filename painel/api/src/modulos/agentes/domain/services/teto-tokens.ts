import {
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_ANOTAR_CARD,
  HABILIDADE_ATUALIZAR_CONTATO,
  HABILIDADE_CONCLUIR,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_RESULTADO_CARD,
  HABILIDADE_TRANSFERIR,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_TRANSFERIR_EQUIPE,
} from '../../../../compartilhado/domain/config-acoes';
import type { LimitesConsumo } from '../../../../compartilhado/domain/limites-consumo';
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
  [HABILIDADE_TRANSFERIR]: 2,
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

// ---------- Teto de tokens por mensagem (ADR teto-de-tokens-por-mensagem, seção 6) ----------

/** `sombra` (fase 1): calcula, mostra, audita e congela, mas nunca exige confirmação nem recusa. `ativo`: aplica a regra. */
export type ModoTetoConsumo = 'sombra' | 'ativo';

export interface PoliticaConsumo {
  modo: ModoTetoConsumo;
  /** Só vale em modo `ativo`. Desligado (decisão do CTO, 16/12/2026): acima do máximo ainda exige confirmação, mas não recusa. */
  bloqueioMaximo: boolean;
}

export type DecisaoConsumo = 'livre' | 'exige_confirmacao' | 'acima_do_maximo';

export interface ConfirmacaoConsumo {
  confirmarExcesso?: boolean;
  estimativaConfirmada?: number;
}

export interface ResultadoDecisaoConsumo {
  /** O que a publicação deve fazer agora (já considerando o modo). */
  decisao: DecisaoConsumo;
  /** A publicação sai com exceção: acima do limite e confirmada pelo cliente. */
  excecaoConfirmada: boolean;
  /** `estimativa - limite`, ou 0. */
  excesso: number;
  /** O que a regra decidiria sem o modo sombra (o que seria exigido). Gravado na auditoria para medir antes de ligar. */
  decisaoDaRegra: DecisaoConsumo;
}

/**
 * Decisão de publicar a partir da estimativa "com ações" (E), recalculada no servidor. Fronteiras: E = limite é livre; E = máximo ainda se confirma.
 * Confirmação vale só se `confirmarExcesso === true` e `estimativaConfirmada >= E` (o rascunho mudou e a estimativa subiu: pede de novo).
 */
export function decidirPublicacaoPorConsumo(
  estimativa: number,
  limites: LimitesConsumo,
  confirmacao: ConfirmacaoConsumo | undefined,
  politica: PoliticaConsumo,
): ResultadoDecisaoConsumo {
  const excesso = Math.max(0, estimativa - limites.limitePorMensagem);
  if (excesso === 0) return { decisao: 'livre', excecaoConfirmada: false, excesso: 0, decisaoDaRegra: 'livre' };

  const confirmada = confirmacao?.confirmarExcesso === true && typeof confirmacao.estimativaConfirmada === 'number' && confirmacao.estimativaConfirmada >= estimativa;
  let decisaoDaRegra: DecisaoConsumo;
  if (estimativa > limites.maximoAbsoluto && politica.bloqueioMaximo) decisaoDaRegra = 'acima_do_maximo';
  else decisaoDaRegra = confirmada ? 'livre' : 'exige_confirmacao';

  // Em modo sombra a publicação nunca pede confirmação, então qualquer confirmação que chegue pela API é ignorada: não há exceção
  // (o teto da versão não sobe e `agente.consumo_excecao_confirmada` não é auditado). `decisaoDaRegra` ainda registra o que a regra decidiria.
  if (politica.modo === 'sombra') return { decisao: 'livre', excecaoConfirmada: false, excesso, decisaoDaRegra };
  return { decisao: decisaoDaRegra, excecaoConfirmada: decisaoDaRegra === 'livre' && confirmada, excesso, decisaoDaRegra };
}

/** Arredondamento do teto confirmado (para cima, em múltiplos de 500). */
export const PASSO_TETO_CONFIRMADO = 500;

/**
 * Teto de execução (`execucao.teto_tokens`) da versão publicada. Fatia 1: SÓ ELEVA um teto já ligado até o valor confirmado; nunca liga nem reduz
 * (sem a fatia 2 o motor só detecta o estouro depois da chamada, e um teto duro de 5.000 faria agentes reais falharem). ADR, decisão D3.
 */
export function tetoDaVersao(tetoDoPerfil: number | null, excecaoConfirmada: boolean, estimativa: number): number | null {
  if (tetoDoPerfil === null) return null;
  if (!excecaoConfirmada) return tetoDoPerfil;
  return Math.max(tetoDoPerfil, Math.ceil(estimativa / PASSO_TETO_CONFIRMADO) * PASSO_TETO_CONFIRMADO);
}

export type SituacaoConsumo = 'dentro' | 'perto' | 'acima' | 'acima_do_maximo';
/** A partir de 90% do limite já é "perto". */
export const FRACAO_PERTO_DO_LIMITE = 0.9;

export function situacaoDoConsumo(estimativa: number, limites: LimitesConsumo): SituacaoConsumo {
  if (estimativa > limites.maximoAbsoluto) return 'acima_do_maximo';
  if (estimativa > limites.limitePorMensagem) return 'acima';
  return estimativa >= limites.limitePorMensagem * FRACAO_PERTO_DO_LIMITE ? 'perto' : 'dentro';
}

/** Aviso ao salvar e na validação (spec 8.1). Não bloqueia. O custo sai da chave de IA da empresa (a Upp não cobra por uso). */
export function avisoConsumoAcimaDoLimite(estimativa: number, limites: LimitesConsumo): string {
  return `Uma mensagem deste agente deve gastar cerca de ${milhar(estimativa)} tokens no total, acima do limite de ${milhar(limites.limitePorMensagem)}. O total soma instruções, base de conhecimento, histórico, resposta e cada consulta ou ação que o agente fizer, e sai da chave de IA da sua empresa. Para reduzir, encurte as instruções, retire trechos da base de que não precisa ou desligue ações que não usa. É uma estimativa.`;
}

/** Aviso de máximo absoluto (spec 8.5). Com o bloqueio desligado, o texto não promete recusa. */
export function avisoConsumoAcimaDoMaximo(estimativa: number, limites: LimitesConsumo, bloqueia: boolean): string {
  const base = `Este agente deve gastar cerca de ${milhar(estimativa)} tokens por mensagem e o máximo ${bloqueia ? 'permitido' : 'definido pela Upp'} é ${milhar(limites.maximoAbsoluto)}.`;
  return bloqueia ? `${base} Reduza as instruções, a base ou as ações para publicar.` : `${base} Reduza as instruções, a base ou as ações. É uma estimativa.`;
}
