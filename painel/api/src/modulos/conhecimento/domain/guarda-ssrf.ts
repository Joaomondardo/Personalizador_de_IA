import { BlockList, isIP } from 'node:net';
import { analisarLinkHttp } from '../../../compartilhado/domain/link';

/** Máximo de redirecionamentos seguidos (docs/architecture.md, seção 7). */
export const MAX_REDIRECIONAMENTOS = 3;

/**
 * URL recusada pela guarda SSRF. `mensagem` já é o texto em linguagem simples para o usuário.
 * Nunca é transitório: a URL tem de mudar.
 */
export class UrlBloqueada extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'UrlBloqueada';
  }
}

const MSG_INVALIDA = 'O endereço do link não é válido. Use um endereço público que comece com http:// ou https://.';
const MSG_NAO_PUBLICO = 'Este endereço não é público, então não podemos ler o conteúdo dele.';

const bloqueados = new BlockList();
const v4 = (rede: string, bits: number) => bloqueados.addSubnet(rede, bits, 'ipv4');
const v6 = (rede: string, bits: number) => bloqueados.addSubnet(rede, bits, 'ipv6');
v4('0.0.0.0', 8); // "esta rede"
v4('10.0.0.0', 8); // privada
v4('100.64.0.0', 10); // CGNAT
v4('127.0.0.0', 8); // loopback
v4('169.254.0.0', 16); // link-local e metadados de nuvem (169.254.169.254)
v4('172.16.0.0', 12); // privada
v4('192.0.0.0', 24);
v4('192.0.2.0', 24); // documentação
v4('192.168.0.0', 16); // privada
v4('198.18.0.0', 15); // testes de rede
v4('198.51.100.0', 24);
v4('203.0.113.0', 24);
v4('224.0.0.0', 4); // multicast
v4('240.0.0.0', 4); // reservado e broadcast
v4('192.88.99.0', 24); // relé 6to4 (descontinuado)

// IPv6: lista de PERMISSÃO. Só unicast global (2000::/3) é alcançável; tudo fora disso é bloqueado,
// inclusive os que embutem um IPv4 (::/96 compatível, ::ffff:0:0/96 mapeado, ::ffff:0:0:0/96 SIIT,
// 64:ff9b::/96 e 64:ff9b:1::/48 NAT64), loopback, única local, link-local e multicast.
const permitidosV6 = new BlockList();
permitidosV6.addSubnet('2000::', 3, 'ipv6');
// Dentro de 2000::/3 ainda há faixas que escondem IPv4 ou não são públicas:
v6('2001::', 23); // protocolos IETF: Teredo (2001::/32), 2001:2::/48, 2001:10::/28 (ORCHID), 2001:20::/28...
v6('2001:db8::', 32); // documentação
v6('2002::', 16); // 6to4 (esconde IPv4)
v6('3fff::', 20); // documentação (RFC 9637)
// Redundantes com a lista de permissão, mantidos de propósito (defesa em profundidade e leitura).
// ::ffff:0:0/96 (IPv4 mapeado) NÃO entra aqui: o Node compara IPv4 como mapeado e a regra bloquearia todo IPv4;
// o mapeado já é recusado pela lista de permissão acima.
v6('::', 96);
v6('::ffff:0:0:0', 96); // SIIT
v6('64:ff9b::', 96);
v6('64:ff9b:1::', 48);
v6('fc00::', 7);
v6('fe80::', 10);
v6('ff00::', 8);

/** `true` se o endereço IP (v4 ou v6) não deve ser acessado: privado, loopback, link-local, metadados etc. */
export function enderecoBloqueado(ip: string): boolean {
  const semEscopo = ip.split('%')[0]!.replace(/^\[|\]$/g, '');
  const familia = isIP(semEscopo);
  if (familia === 0) return true; // não é IP: por segurança, bloqueia
  if (familia === 4) return bloqueados.check(semEscopo, 'ipv4');
  // IPv4 embutido em IPv6 nunca passa: a forma textual não importa (::7f00:1, ::ffff:0:127.0.0.1, 64:ff9b:1::7f00:1...).
  if (!permitidosV6.check(semEscopo, 'ipv6')) return true;
  return bloqueados.check(semEscopo, 'ipv6');
}

const SUFIXOS_INTERNOS = ['.localhost', '.local', '.localdomain', '.internal', '.intranet', '.lan', '.home', '.corp'];

/** `true` para nomes que nunca são públicos (`localhost`, `*.internal`...). A resolução de DNS vem depois. */
export function hostInterno(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  return h === 'localhost' || h === 'metadata' || !h.includes('.') || SUFIXOS_INTERNOS.some((s) => h.endsWith(s));
}

/**
 * Checagem sintática (sem rede): só http/https, sem credenciais, host que não seja interno nem IP bloqueado.
 * `new URL` já normaliza formas como `0x7f.1` e `2130706433` para `127.0.0.1`.
 */
export function validarUrl(entrada: string): URL {
  // A conferência do link é a mesma do Site da empresa e da pergunta do tipo link (compartilhado/domain/link.ts).
  const analisado = analisarLinkHttp(entrada);
  if (!analisado.ok) {
    if (analisado.problema === 'ESQUEMA') throw new UrlBloqueada('Só aceitamos links que começam com http:// ou https://.');
    throw new UrlBloqueada(analisado.problema === 'DOMINIO' ? MSG_NAO_PUBLICO : MSG_INVALIDA);
  }
  const url = analisado.url;
  if (url.username || url.password) throw new UrlBloqueada(MSG_INVALIDA);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host) throw new UrlBloqueada(MSG_INVALIDA);
  if (isIP(host)) {
    if (enderecoBloqueado(host)) throw new UrlBloqueada(MSG_NAO_PUBLICO);
  } else if (hostInterno(host)) {
    throw new UrlBloqueada(MSG_NAO_PUBLICO);
  }
  return url;
}

export interface EnderecoResolvido {
  address: string;
  family: 4 | 6;
}

/**
 * Escolhe o endereço ao qual a conexão será fixada. Se QUALQUER endereço resolvido for bloqueado, recusa:
 * um nome que aponta também para rede interna é tratado como interno. Conectar neste IP (e não no nome)
 * evita nova resolução e, com ela, o DNS rebinding.
 */
export function escolherEndereco(host: string, enderecos: readonly EnderecoResolvido[]): EnderecoResolvido {
  if (isIP(host.replace(/^\[|\]$/g, ''))) {
    const literal = host.replace(/^\[|\]$/g, '');
    if (enderecoBloqueado(literal)) throw new UrlBloqueada(MSG_NAO_PUBLICO);
    return { address: literal, family: isIP(literal) === 6 ? 6 : 4 };
  }
  if (!enderecos.length) throw new UrlBloqueada('Não encontramos este endereço na internet.');
  if (enderecos.some((e) => enderecoBloqueado(e.address))) throw new UrlBloqueada(MSG_NAO_PUBLICO);
  return enderecos[0]!;
}
