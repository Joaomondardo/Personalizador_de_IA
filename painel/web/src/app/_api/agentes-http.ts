// Chamada HTTP dos dominios de agente. Igual a `lib/api`, mas preserva `detalhes` do erro
// (campos bloqueados, pendencias de publicacao, revisao atual do rascunho), que `ErroApi` descarta.
// O erro continua sendo um `ErroApi`, entao `tratarErro` (401) e `mensagemDeErro` funcionam como sempre.
import { ErroApi, type ProblemaCampo } from '@/lib/api';

export class ErroApiDetalhado extends ErroApi {
  constructor(
    status: number,
    codigo: string,
    mensagem: string,
    campos: ProblemaCampo[],
    readonly detalhes: unknown,
  ) {
    super(status, codigo, mensagem, campos);
    this.name = 'ErroApiDetalhado';
  }
}

export function detalhesDe<T = Record<string, unknown>>(e: unknown): T | undefined {
  return e instanceof ErroApiDetalhado && e.detalhes && typeof e.detalhes === 'object' ? (e.detalhes as T) : undefined;
}

type Consulta = Record<string, string | number | boolean | null | undefined>;

function montarUrl(caminho: string, consulta?: Consulta): string {
  const base = `/api${caminho.startsWith('/') ? caminho : `/${caminho}`}`;
  if (!consulta) return base;
  const params = new URLSearchParams();
  for (const [chave, valor] of Object.entries(consulta)) {
    if (valor !== undefined && valor !== null && valor !== '') params.set(chave, String(valor));
  }
  const texto = params.toString();
  return texto ? `${base}?${texto}` : base;
}

export async function chamar<T>(metodo: string, caminho: string, opcoes: { corpo?: unknown; consulta?: Consulta; sinal?: AbortSignal; aoFechar?: boolean } = {}): Promise<T> {
  let resposta: Response;
  const corpo = opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo);
  try {
    resposta = await fetch(montarUrl(caminho, opcoes.consulta), {
      method: metodo,
      credentials: 'include',
      headers: opcoes.corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo,
      // Com a página fechando, o navegador só termina o envio com `keepalive`, e recusa corpo acima de 64 KiB nele.
      keepalive: opcoes.aoFechar === true && corpo !== undefined && new Blob([corpo]).size <= 60_000,
      signal: opcoes.sinal,
    });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') throw erro;
    throw new ErroApiDetalhado(0, 'SEM_CONEXAO', 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.', [], undefined);
  }
  if (resposta.status === 204) return undefined as T;
  const tipo = resposta.headers.get('content-type') ?? '';
  // Pedido cancelado com o corpo ainda a caminho: segue como cancelamento, não como "corpo vazio" (ver lib/api.ts).
  const dados: unknown = tipo.includes('json')
    ? await resposta.json().catch((erro: unknown) => {
        if (erro instanceof DOMException && erro.name === 'AbortError') throw erro;
        return null;
      })
    : await resposta.text();
  if (!resposta.ok) {
    const e = (dados && typeof dados === 'object' ? dados : {}) as Partial<{ codigo: string; mensagem: string; campos: ProblemaCampo[]; detalhes: unknown }>;
    throw new ErroApiDetalhado(resposta.status, e.codigo ?? 'ERRO_DESCONHECIDO', e.mensagem ?? 'Algo deu errado. Tente novamente em instantes.', e.campos ?? [], e.detalhes);
  }
  return dados as T;
}

export const http = {
  get: <T>(caminho: string, sinal?: AbortSignal, consulta?: Consulta) => chamar<T>('GET', caminho, { sinal, consulta }),
  post: <T>(caminho: string, corpo?: unknown, sinal?: AbortSignal) => chamar<T>('POST', caminho, { corpo: corpo ?? {}, sinal }),
  put: <T>(caminho: string, corpo?: unknown) => chamar<T>('PUT', caminho, { corpo }),
  patch: <T>(caminho: string, corpo?: unknown, aoFechar?: boolean) => chamar<T>('PATCH', caminho, { corpo, aoFechar }),
};
