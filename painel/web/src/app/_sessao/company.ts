// A `company` e o uuid da conta no Uppchannel (`tenants.id`). Identificador publico, nunca credencial e nunca o slug.
const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Normaliza (trim + minusculas) e devolve o uuid, ou null se o texto nao tem formato de uuid (slug antigo, lixo, vazio). */
export function normalizarCompany(valor: string | null | undefined): string | null {
  const v = (valor ?? '').trim().toLowerCase();
  return FORMATO_UUID.test(v) ? v : null;
}
