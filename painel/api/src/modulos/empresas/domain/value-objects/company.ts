/**
 * Identificador da empresa na URL (`?company=`): o uuid de `tenants.id`. Não é credencial, mas também não é
 * adivinhável. Qualquer texto fora deste formato (slug antigo, vazio, comprido) é tratado como "empresa inexistente"
 * antes de chegar ao banco: um valor inválido em coluna uuid faria o Postgres falhar e a API responder 500, o que
 * separaria "malformado" de "inexistente".
 */
const PADRAO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Forma canônica: sem espaços nas pontas e em minúsculas (também usada nas chaves de limitação). */
export function normalizarCompany(valor: string): string {
  return valor.trim().toLowerCase();
}

export function companyValido(valor: string): boolean {
  return PADRAO_UUID.test(valor);
}

/** Normaliza e valida de uma vez: `null` se o texto não for um uuid. Nunca lança. */
export function companyCanonico(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const chave = normalizarCompany(valor);
  return companyValido(chave) ? chave : null;
}

const CARACTERES_SLUG_INVALIDOS = /[^a-z0-9]+/g;

/**
 * Rótulo interno único da empresa (`tenants.company`, o "slug"). Gerado pelo servidor, nunca digitado nem exibido
 * ao cliente: nome sem acento, minúsculas e hífen (máx. 32) mais `-` e 4 hexadecimais para evitar colisão.
 */
export function gerarSlug(nome: string, sufixoHex: string): string {
  const base = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(CARACTERES_SLUG_INVALIDOS, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/g, '');
  return `${base || 'empresa'}-${sufixoHex}`;
}
