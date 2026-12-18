const MARCA = '[REDIGIDO]';
const PROFUNDIDADE_MAXIMA = 8;

/** Chaves cujo valor textual ou estruturado nunca deve ir para log ou auditoria. */
const CHAVE_SENSIVEL =
  /senha|password|passwd|token|chave|segredo|secret|credencial|prompt|mensagem|authorization|cookie|api[-_]?key|conteudo|texto/i;

const PADROES_TEXTO: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, `Bearer ${MARCA}`],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, MARCA],
  [/\bv1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]*/g, MARCA],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, MARCA],
];

/** Mascara padrões de segredo dentro de um texto livre (mensagens de erro, URLs). */
export function redigirTexto(texto: string): string {
  return PADROES_TEXTO.reduce((t, [padrao, troca]) => t.replace(padrao, troca), texto);
}

/**
 * Cópia profunda sem dados sensíveis: remove o valor de chaves como senha, token, chave,
 * segredo, credencial, prompt e mensagem. Números e booleanos ficam (ex.: `tetoTokens: 4000`).
 */
export function redigir<T>(valor: T): T {
  return redigirValor(valor, 0, new WeakSet()) as T;
}

function redigirValor(valor: unknown, nivel: number, vistos: WeakSet<object>): unknown {
  if (valor === null || valor === undefined) return valor;
  if (typeof valor === 'string') return redigirTexto(valor);
  if (typeof valor !== 'object') return valor;
  if (valor instanceof Date) return valor.toISOString();
  if (valor instanceof Error) return { erro: valor.name, mensagem: redigirTexto(valor.message) };
  if (vistos.has(valor)) return '[CIRCULAR]';
  if (nivel >= PROFUNDIDADE_MAXIMA) return '[PROFUNDO]';
  vistos.add(valor);
  if (Array.isArray(valor)) return valor.map((v) => redigirValor(v, nivel + 1, vistos));
  const saida: Record<string, unknown> = {};
  for (const [chave, v] of Object.entries(valor)) {
    const escalarSeguro = typeof v === 'number' || typeof v === 'boolean' || v === null || v === undefined;
    saida[chave] = CHAVE_SENSIVEL.test(chave) && !escalarSeguro ? MARCA : redigirValor(v, nivel + 1, vistos);
  }
  return saida;
}
