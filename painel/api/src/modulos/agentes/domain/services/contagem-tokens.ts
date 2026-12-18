// Contagem de tokens (ADR teto-de-tokens-por-mensagem, seção 3). Função pura: recebe os codificadores já prontos.
// O adaptador que carrega o tokenizador fica em `infrastructure/adapters/codificador-tokens.ts` (domain/ não importa a biblioteca).

export type Codificacao = 'o200k_base' | 'cl100k_base';
/** Porta pura, sem I/O: conta os tokens de um texto como se ele fosse texto comum (marcas especiais valem como texto). */
export interface Codificador {
  contar(texto: string): number;
}
export type MetodoContagem = 'tokenizador' | 'aproximacao';

/**
 * Mapa modelo -> codificação, por PREFIXO MAIS LONGO do id do modelo (minúsculo). Espelha `contrato/tokens/codificacoes.json`
 * (um teste confere a igualdade). Modelo novo com prefixo desconhecido cai na aproximação até a Upp acrescentar o prefixo aqui e no arquivo.
 */
export const PREFIXOS_CODIFICACAO: ReadonlyArray<{ prefixo: string; codificacao: Codificacao }> = [
  { prefixo: 'gpt-5', codificacao: 'o200k_base' },
  { prefixo: 'gpt-4.1', codificacao: 'o200k_base' },
  { prefixo: 'gpt-4o', codificacao: 'o200k_base' },
  { prefixo: 'chatgpt-4o', codificacao: 'o200k_base' },
  { prefixo: 'o1', codificacao: 'o200k_base' },
  { prefixo: 'o3', codificacao: 'o200k_base' },
  { prefixo: 'o4', codificacao: 'o200k_base' },
  { prefixo: 'gpt-oss', codificacao: 'o200k_base' },
  { prefixo: 'gpt-4', codificacao: 'cl100k_base' },
  { prefixo: 'gpt-3.5', codificacao: 'cl100k_base' },
];

/** Provedor de demonstração: o consumo real é zero, mas a tela mostra a estimativa como se fosse real. */
export const CODIFICACAO_DEMONSTRACAO: Codificacao = 'o200k_base';
/** Caracteres por token medidos (≈ 4) e margem de segurança explícita de 20% da aproximação. */
export const CARACTERES_POR_TOKEN_APROXIMACAO = 4;
export const MARGEM_APROXIMACAO = 1.2;

export interface ModeloParaContagem {
  provedorTipo: string;
  id: string;
}

/** `null` = sem codificação conhecida (usa a aproximação). */
export function codificacaoDoModelo(provedorTipo: string, modelo: string): Codificacao | null {
  if (provedorTipo === 'demonstracao') return CODIFICACAO_DEMONSTRACAO;
  if (provedorTipo !== 'openai') return null;
  const id = modelo.trim().toLowerCase();
  let melhor: { prefixo: string; codificacao: Codificacao } | null = null;
  for (const p of PREFIXOS_CODIFICACAO) {
    if (id.startsWith(p.prefixo) && (!melhor || p.prefixo.length > melhor.prefixo.length)) melhor = p;
  }
  return melhor?.codificacao ?? null;
}

/** `ceil(caracteres / 4 × 1,20)`. Conta pontos de código, não unidades UTF-16, para emoji não pesar em dobro. */
export function aproximarTokens(texto: string): number {
  if (!texto) return 0;
  return Math.ceil(([...texto].length / CARACTERES_POR_TOKEN_APROXIMACAO) * MARGEM_APROXIMACAO);
}

/**
 * Conta os tokens de um texto para o modelo. Codificador ausente ou que falhe = aproximação, nunca exceção:
 * a estimativa sempre sai (critério 15 da spec).
 */
export function contarTokens(
  texto: string,
  modelo: ModeloParaContagem,
  codificadores: Partial<Record<Codificacao, Codificador>>,
): { tokens: number; metodo: MetodoContagem } {
  const codificacao = codificacaoDoModelo(modelo.provedorTipo, modelo.id);
  const codificador = codificacao ? codificadores[codificacao] : undefined;
  if (codificador) {
    try {
      return { tokens: texto ? codificador.contar(texto) : 0, metodo: 'tokenizador' };
    } catch {
      // cai na aproximação abaixo
    }
  }
  return { tokens: aproximarTokens(texto), metodo: 'aproximacao' };
}
