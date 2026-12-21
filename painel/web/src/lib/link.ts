// Link http(s) que o cliente digita num campo. Mesma regra da API (painel/api/src/compartilhado/domain/link.ts, PR T1; João, 21/12):
// começa com http:// ou https://, tem domínio com ponto e sem parte vazia (ou é um endereço IP) e não tem espaço no meio.
// A tela confere antes de enviar; quem decide é a API.

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function ehIp(host: string): boolean {
  if (host.includes(':')) return true; // IPv6: o URL do navegador só aceita IPv6 válido entre colchetes
  const m = IPV4.exec(host);
  return m !== null && m.slice(1).every((n) => Number(n) <= 255);
}

function dominioValido(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (ehIp(h)) return true;
  const partes = h.split('.');
  return partes.length >= 2 && partes.every((p) => p.length > 0);
}

export function linkHttpValido(valor: string): boolean {
  const v = valor.trim();
  if (v === '' || /\s/.test(v)) return false;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return false;
  }
  return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '' && dominioValido(url.hostname);
}
