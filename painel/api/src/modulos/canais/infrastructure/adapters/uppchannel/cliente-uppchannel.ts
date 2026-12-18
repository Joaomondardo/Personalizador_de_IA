import type { CredenciaisCanal } from '../../../domain/canal';
import type { RequisicaoUppchannel } from './mapeamento-uppchannel';

export const TEMPO_LIMITE_UPPCHANNEL_MS = 15_000;
const LIMITE_CORPO = 1_000_000;

type Fetch = typeof fetch;

/**
 * Resultado de uma chamada: nunca lança. `status` nulo = não houve resposta (rede ou tempo).
 * `falhaRede`: `conexao` = a conexão nem chegou a ser feita (recusada, nome não achado, tempo de conexão): o pedido NÃO foi enviado e repetir é seguro;
 * `tempo` = tempo total esgotado e `rede` = queda de rede: o pedido pode ter sido enviado, então pode ter sido executado.
 */
export interface RespostaUppchannel {
  status: number | null;
  corpo: unknown;
  falhaRede: 'tempo' | 'rede' | 'conexao' | null;
}

/** Códigos do Node/undici que só acontecem ANTES de o pedido ser enviado. */
const CODIGOS_ANTES_DO_ENVIO: ReadonlySet<string> = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

function falhouAntesDoEnvio(erro: unknown): boolean {
  const causa = (erro as { cause?: { code?: unknown; errors?: unknown } } | null)?.cause;
  const codigos = [causa?.code, ...(Array.isArray(causa?.errors) ? causa.errors.map((e: { code?: unknown }) => e?.code) : [])];
  // Na dúvida (qualquer outro código ou nenhum), conta como queda depois do envio: o resultado fica incerto e nada se repete.
  return codigos.some((c) => typeof c === 'string' && CODIGOS_ANTES_DO_ENVIO.has(c));
}

/**
 * Valor do cabeçalho Authorization. O fluxo em uso no Uppchannel (n8n, conferido em 13/12/2026) envia o token
 * como foi cadastrado, sem prefixo; por isso a primeira tentativa é o valor puro. Como não se sabe se o token
 * cadastrado já traz "Bearer ", um 401 leva a UMA nova tentativa na outra forma (com ou sem o prefixo).
 */
export function formasDeAutorizacao(token: string): [string, string] {
  const puro = token.trim();
  const semPrefixo = puro.replace(/^bearer\s+/i, '');
  return [puro, semPrefixo === puro ? `Bearer ${puro}` : semPrefixo];
}

/**
 * Cliente HTTP mínimo da API Uppchannel. Aplica o limite de taxa por empresa e o tempo limite, e nunca
 * registra corpo, token nem URL completa. Sem rede em teste: recebe um `fetch` de dublê.
 */
export class ClienteUppchannel {
  constructor(
    private readonly limitarTaxa: (tenantId: string) => Promise<void>,
    private readonly fetchFn: Fetch = fetch,
    private readonly tempoLimiteMs: number = TEMPO_LIMITE_UPPCHANNEL_MS,
  ) {}

  /** `opcoes.tempoLimiteMs`: tempo limite menor para uma leitura de tela (vale para cada tentativa); sem ele, o padrão do cliente. */
  async chamar(cred: CredenciaisCanal, req: RequisicaoUppchannel, opcoes: { tempoLimiteMs?: number } = {}): Promise<RespostaUppchannel> {
    const tempo = opcoes.tempoLimiteMs ?? this.tempoLimiteMs;
    const [primeira, alternativa] = formasDeAutorizacao(cred.uppchannelToken ?? '');
    const r = await this.tentar(cred, req, primeira, tempo);
    return r.status === 401 ? this.tentar(cred, req, alternativa, tempo) : r;
  }

  private async tentar(cred: CredenciaisCanal, req: RequisicaoUppchannel, autorizacao: string, tempoLimiteMs: number): Promise<RespostaUppchannel> {
    await this.limitarTaxa(cred.tenantId);
    try {
      const resposta = await this.fetchFn(`${cred.uppchannelApiUrl.replace(/\/+$/, '')}${req.caminho}`, {
        method: req.metodo,
        headers: {
          Authorization: autorizacao,
          Accept: 'application/json',
          ...(req.corpo ? { 'Content-Type': 'application/json' } : {}),
        },
        body: req.corpo ? JSON.stringify(req.corpo) : undefined,
        signal: AbortSignal.timeout(tempoLimiteMs),
        redirect: 'error',
      });
      const texto = (await resposta.text()).slice(0, LIMITE_CORPO);
      let corpo: unknown = null;
      try {
        corpo = texto ? JSON.parse(texto) : null;
      } catch {
        corpo = null;
      }
      return { status: resposta.status, corpo, falhaRede: null };
    } catch (erro) {
      const nome = erro instanceof Error ? erro.name : '';
      if (nome === 'TimeoutError' || nome === 'AbortError') return { status: null, corpo: null, falhaRede: 'tempo' };
      return { status: null, corpo: null, falhaRede: falhouAntesDoEnvio(erro) ? 'conexao' : 'rede' };
    }
  }
}
