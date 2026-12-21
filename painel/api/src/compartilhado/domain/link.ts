// Link http(s): a conferência é uma só para o Site da empresa (Sobre a empresa), o link da base de conhecimento e a pergunta do tipo
// link (PR T1; João, 21/12). Cada uso acrescenta só o que é dele: o Site completa o https:// de quem digita só o domínio; a base de
// conhecimento ainda recusa endereço interno (guarda-ssrf.ts).
import { isIP } from 'node:net';

export type ProblemaLink = 'FORMATO' | 'ESQUEMA' | 'DOMINIO';
export type LinkAnalisado = { ok: true; url: URL } | { ok: false; problema: ProblemaLink };

/** Domínio com ponto e sem parte vazia (`exemplo.com.br`), ou um endereço IP. */
function dominioValido(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(h)) return true;
  const partes = h.split('.');
  return partes.length >= 2 && partes.every((p) => p.length > 0);
}

/** Endereço que começa com http:// ou https:// e tem domínio válido. Não olha a rede. */
export function analisarLinkHttp(valor: string): LinkAnalisado {
  let url: URL;
  try {
    url = new URL(valor.trim());
  } catch {
    return { ok: false, problema: 'FORMATO' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, problema: 'ESQUEMA' };
  if (!url.hostname || !dominioValido(url.hostname)) return { ok: false, problema: 'DOMINIO' };
  return { ok: true, url };
}

/** Link que o cliente digita num campo: http:// ou https://, domínio válido e sem espaços no meio. */
export function linkHttpValido(valor: string): boolean {
  const v = valor.trim();
  return v !== '' && !/\s/.test(v) && analisarLinkHttp(v).ok;
}
