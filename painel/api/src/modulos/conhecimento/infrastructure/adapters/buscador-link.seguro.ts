import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import type { Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import type { BuscadorLink, PaginaBuscada } from '../../application/ports/buscador-link.port';
import { ErroProcessamento } from '../../domain/erros-item';
import { type EnderecoResolvido, escolherEndereco, MAX_REDIRECIONAMENTOS, validarUrl } from '../../domain/guarda-ssrf';

export interface PedidoTransporte {
  url: URL;
  /** IP já validado pela guarda: a conexão é feita NESTE endereço, sem nova resolução (anti DNS rebinding). */
  endereco: EnderecoResolvido;
  timeoutMs: number;
  maxBytes: number;
}

export interface RespostaTransporte {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  corpo: Buffer;
}

export type Transporte = (pedido: PedidoTransporte) => Promise<RespostaTransporte>;
export type Resolvedor = (host: string) => Promise<EnderecoResolvido[]>;

const REDIRECIONAMENTOS = new Set([301, 302, 303, 307, 308]);
const SEM_BRACKETS = (host: string) => host.replace(/^\[|\]$/g, '');

export const resolvedorDns: Resolvedor = async (host) => {
  try {
    const enderecos = await dnsLookup(host, { all: true, verbatim: true });
    return enderecos.map((e) => ({ address: e.address, family: e.family === 6 ? 6 : 4 }));
  } catch (erro) {
    const codigo = (erro as NodeJS.ErrnoException).code;
    if (codigo === 'ENOTFOUND' || codigo === 'ENODATA') throw new ErroProcessamento('Não encontramos este endereço na internet.', false);
    throw new ErroProcessamento('Não foi possível consultar o endereço do link agora.', true);
  }
};

/** Uma requisição HTTP(S) fixada no IP já validado. Limites de tempo e de bytes aplicados aqui. */
export const transporteHttp: Transporte = ({ url, endereco, timeoutMs, maxBytes }) =>
  new Promise<RespostaTransporte>((resolve, reject) => {
    const cliente = url.protocol === 'https:' ? https : http;
    const host = SEM_BRACKETS(url.hostname);
    let concluido = false;
    const terminar = (fn: () => void) => {
      if (concluido) return;
      concluido = true;
      clearTimeout(prazo);
      fn();
    };
    const req = cliente.request(
      {
        hostname: host,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        agent: false,
        headers: { 'user-agent': 'UppPersonalizadorBot/1.0', accept: 'text/html,text/plain;q=0.9', 'accept-encoding': 'identity', host: url.host },
        servername: isIP(host) ? undefined : host, // SNI e validação do certificado pelo nome, não pelo IP
        lookup: ((_nome: string, opcoes: { all?: boolean }, cb: (...args: unknown[]) => void) => {
          if (opcoes?.all) cb(null, [{ address: endereco.address, family: endereco.family }]);
          else cb(null, endereco.address, endereco.family);
        }) as never,
      },
      (res) => {
        const partes: Buffer[] = [];
        let total = 0;
        const declarado = Number(res.headers['content-length'] ?? 0);
        if (declarado > maxBytes) {
          res.destroy();
          terminar(() => reject(new ErroProcessamento('O conteúdo do link é grande demais para ser processado.', false)));
          return;
        }
        res.on('data', (parte: Buffer) => {
          total += parte.length;
          if (total > maxBytes) {
            res.destroy();
            terminar(() => reject(new ErroProcessamento('O conteúdo do link é grande demais para ser processado.', false)));
            return;
          }
          partes.push(parte);
        });
        res.on('end', () => terminar(() => resolve({ status: res.statusCode ?? 0, headers: res.headers, corpo: Buffer.concat(partes) })));
        res.on('error', () => terminar(() => reject(new ErroProcessamento('A conexão com o link foi interrompida.', true))));
        res.on('aborted', () => terminar(() => reject(new ErroProcessamento('A conexão com o link foi interrompida.', true))));
      },
    );
    // Prazo total da requisição, contado desde o início (não só entre pacotes).
    const prazo = setTimeout(() => {
      req.destroy();
      terminar(() => reject(new ErroProcessamento('O link demorou demais para responder.', true)));
    }, timeoutMs);
    req.on('error', (erro: NodeJS.ErrnoException) => {
      const certificado = /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS/.test(erro.code ?? '');
      terminar(() =>
        reject(
          certificado
            ? new ErroProcessamento('O certificado de segurança do site não é válido.', false)
            : new ErroProcessamento('Não foi possível abrir o link agora.', true),
        ),
      );
    });
    req.end();
  });

const MSG_REDIRECIONAMENTOS = 'O link redireciona vezes demais.';

function mensagemDeStatus(status: number): ErroProcessamento {
  if (status === 404 || status === 410) return new ErroProcessamento(`A página não foi encontrada (erro ${status}).`, false);
  if (status === 401 || status === 403) return new ErroProcessamento(`O site não permite a leitura automática desta página (erro ${status}).`, false);
  if (status === 429 || status >= 500) return new ErroProcessamento(`O site não respondeu direito (erro ${status}). Vamos tentar de novo.`, true);
  return new ErroProcessamento(`Não foi possível ler esta página (erro ${status}).`, false);
}

function decodificar(corpo: Buffer, contentType: string): string {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(corpo.subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(corpo);
  } catch {
    return new TextDecoder('utf-8').decode(corpo);
  }
}

/**
 * Busca de link com guarda SSRF (arquitetura, seção 7): só http/https; DNS resolvido e TODOS os endereços
 * conferidos; conexão fixada no IP validado; no máximo 3 redirects com revalidação completa de cada salto;
 * limites de tempo e de bytes; só `text/html` e `text/plain`. Construído por factory no módulo (dependências injetáveis nos testes).
 */
export class BuscadorLinkSeguro implements BuscadorLink {
  constructor(
    private readonly ambiente: Pick<Ambiente, 'LINK_FETCH_TIMEOUT_MS' | 'LINK_FETCH_MAX_BYTES'>,
    private readonly resolver: Resolvedor = resolvedorDns,
    private readonly transporte: Transporte = transporteHttp,
  ) {}

  async buscar(entrada: string): Promise<PaginaBuscada> {
    const prazoFinal = Date.now() + this.ambiente.LINK_FETCH_TIMEOUT_MS;
    let atual = validarUrl(entrada);
    for (let salto = 0; ; salto++) {
      const host = SEM_BRACKETS(atual.hostname);
      const enderecos = isIP(host) ? [] : await this.resolver(host);
      const endereco = escolherEndereco(host, enderecos);
      const restante = prazoFinal - Date.now();
      if (restante <= 0) throw new ErroProcessamento('O link demorou demais para responder.', true);

      const resposta = await this.transporte({ url: atual, endereco, timeoutMs: restante, maxBytes: this.ambiente.LINK_FETCH_MAX_BYTES });

      if (REDIRECIONAMENTOS.has(resposta.status)) {
        const destino = resposta.headers.location;
        if (typeof destino !== 'string' || !destino) throw new ErroProcessamento('O link redireciona para um endereço inválido.', false);
        if (salto >= MAX_REDIRECIONAMENTOS) throw new ErroProcessamento(MSG_REDIRECIONAMENTOS, false);
        let proximo: string;
        try {
          proximo = new URL(destino, atual).href;
        } catch {
          throw new ErroProcessamento('O link redireciona para um endereço inválido.', false);
        }
        atual = validarUrl(proximo); // cada salto passa pela guarda inteira de novo
        continue;
      }
      if (resposta.status < 200 || resposta.status >= 300) throw mensagemDeStatus(resposta.status);

      const contentType = String(resposta.headers['content-type'] ?? '');
      const tipo = contentType.split(';')[0]!.trim().toLowerCase();
      if (tipo !== 'text/html' && tipo !== 'text/plain') {
        throw new ErroProcessamento('Este link não é uma página de texto. Só lemos páginas web (HTML) e texto simples.', false);
      }
      return { tipoConteudo: tipo, corpo: decodificar(resposta.corpo, contentType), urlFinal: atual.href };
    }
  }
}
