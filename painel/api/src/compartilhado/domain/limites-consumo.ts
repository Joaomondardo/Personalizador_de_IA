// Limites de consumo por mensagem (ADR teto-de-tokens-por-mensagem, seções 4 e 6.1). Ficam em `agent_profiles.limites` (JSON existente)
// com chaves planas, como `resposta.tamanhoMaximo`. Em `compartilhado/domain` porque `perfis` (valida e grava) e `agentes` (lê e aplica)
// precisam da mesma regra e um módulo não importa o domínio do outro.

/** Chaves em `agent_profiles.limites`. Ausentes = padrão do código (perfis existentes não precisam de migração). */
export const CHAVE_LIMITE_POR_MENSAGEM = 'consumo.limitePorMensagem';
export const CHAVE_MAXIMO_ABSOLUTO = 'consumo.maximoAbsoluto';
export const CHAVES_LIMITES_CONSUMO: readonly string[] = [CHAVE_LIMITE_POR_MENSAGEM, CHAVE_MAXIMO_ABSOLUTO];

/** Decisões do dono (16/12/2026): 5.000 por mensagem e máximo absoluto de 10.000. O máximo só passa a bloquear depois da medição. */
export const LIMITE_POR_MENSAGEM_PADRAO = 5000;
export const MAXIMO_ABSOLUTO_PADRAO = 10_000;
/** Faixa aceita para os dois números. */
export const LIMITE_CONSUMO_MINIMO = 1000;
export const LIMITE_CONSUMO_MAXIMO = 50_000;

export interface LimitesConsumo {
  limitePorMensagem: number;
  maximoAbsoluto: number;
}

export const LIMITES_CONSUMO_PADRAO: LimitesConsumo = { limitePorMensagem: LIMITE_POR_MENSAGEM_PADRAO, maximoAbsoluto: MAXIMO_ABSOLUTO_PADRAO };

const faixaValida = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= LIMITE_CONSUMO_MINIMO && n <= LIMITE_CONSUMO_MAXIMO;

export interface ProblemaLimitesConsumo {
  /** Chave de `limites` com o problema. */
  chave: string;
  mensagem: string;
}

/**
 * Invariantes: inteiros, 1.000 ≤ limite ≤ máximo ≤ 50.000. Valida só o que veio; o que falta vale o padrão do código
 * (então `limite` sozinho acima de 10.000 também é recusado, porque passaria do máximo padrão).
 */
export function validarLimitesConsumo(entrada: Record<string, unknown>): ProblemaLimitesConsumo[] {
  const problemas: ProblemaLimitesConsumo[] = [];
  const faixa = `Use um número inteiro de ${LIMITE_CONSUMO_MINIMO} a ${LIMITE_CONSUMO_MAXIMO}.`;
  const temLimite = CHAVE_LIMITE_POR_MENSAGEM in entrada;
  const temMaximo = CHAVE_MAXIMO_ABSOLUTO in entrada;
  if (temLimite && !faixaValida(entrada[CHAVE_LIMITE_POR_MENSAGEM])) problemas.push({ chave: CHAVE_LIMITE_POR_MENSAGEM, mensagem: faixa });
  if (temMaximo && !faixaValida(entrada[CHAVE_MAXIMO_ABSOLUTO])) problemas.push({ chave: CHAVE_MAXIMO_ABSOLUTO, mensagem: faixa });
  if (problemas.length === 0 && (temLimite || temMaximo)) {
    const limite = (temLimite ? entrada[CHAVE_LIMITE_POR_MENSAGEM] : LIMITE_POR_MENSAGEM_PADRAO) as number;
    const maximo = (temMaximo ? entrada[CHAVE_MAXIMO_ABSOLUTO] : MAXIMO_ABSOLUTO_PADRAO) as number;
    if (limite > maximo) problemas.push({ chave: temMaximo ? CHAVE_MAXIMO_ABSOLUTO : CHAVE_LIMITE_POR_MENSAGEM, mensagem: 'O limite por mensagem não pode passar do máximo absoluto.' });
  }
  return problemas;
}

/** Lê os limites de um perfil. Nunca lança: valor ausente ou inválido vira o padrão (a estimativa sempre sai). */
export function limitesConsumoDoPerfil(limites: Record<string, number> | undefined): LimitesConsumo {
  const bruto = limites ?? {};
  const limite = bruto[CHAVE_LIMITE_POR_MENSAGEM];
  const maximo = bruto[CHAVE_MAXIMO_ABSOLUTO];
  const efetivo: LimitesConsumo = {
    limitePorMensagem: faixaValida(limite) ? limite : LIMITE_POR_MENSAGEM_PADRAO,
    maximoAbsoluto: faixaValida(maximo) ? maximo : MAXIMO_ABSOLUTO_PADRAO,
  };
  // Combinação incoerente gravada à mão: volta aos dois padrões em vez de adivinhar.
  return efetivo.limitePorMensagem <= efetivo.maximoAbsoluto ? efetivo : { ...LIMITES_CONSUMO_PADRAO };
}
