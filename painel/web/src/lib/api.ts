// Cliente HTTP do painel. Todas as chamadas vão para /api/*, que o Next reescreve para a API
// (mesma origem: o cookie de sessão httpOnly e a checagem de Origin funcionam sem CORS).
// Só para o navegador: componentes de servidor não têm o cookie do usuário.

export interface ProblemaCampo {
  campo: string;
  mensagem: string;
}

/** Erro da API: `{ codigo, mensagem }` (mais `campos` em erro de validação). */
export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
    readonly campos: ProblemaCampo[] = [],
    /** Dado extra de alguns erros (ex.: os agentes que impedem a ação). Cada código define o formato. */
    readonly detalhes?: unknown,
  ) {
    super(mensagem);
    this.name = 'ErroApi';
  }
}

type Consulta = Record<string, string | number | boolean | null | undefined>;

interface Opcoes {
  corpo?: unknown;
  consulta?: Consulta;
  sinal?: AbortSignal;
}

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

export async function chamarApi<T>(metodo: string, caminho: string, opcoes: Opcoes = {}): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(montarUrl(caminho, opcoes.consulta), {
      method: metodo,
      credentials: 'include',
      headers: opcoes.corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
      signal: opcoes.sinal,
    });
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') throw erro;
    throw new ErroApi(0, 'SEM_CONEXAO', 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.');
  }

  if (resposta.status === 204) return undefined as T;
  const tipo = resposta.headers.get('content-type') ?? '';
  // Pedido cancelado com o corpo ainda a caminho: a leitura falha com AbortError. Isso segue como cancelamento (quem chamou ignora);
  // tratar como "corpo vazio" entregava `null` no lugar dos dados e derrubava a tela que os esperava.
  const dados: unknown = tipo.includes('json')
    ? await resposta.json().catch((erro: unknown) => {
        if (erro instanceof DOMException && erro.name === 'AbortError') throw erro;
        return null;
      })
    : await resposta.text();

  if (!resposta.ok) {
    const e = (dados && typeof dados === 'object' ? dados : {}) as Partial<{ codigo: string; mensagem: string; campos: ProblemaCampo[]; detalhes: unknown }>;
    throw new ErroApi(
      resposta.status,
      e.codigo ?? 'ERRO_DESCONHECIDO',
      e.mensagem ?? 'Algo deu errado. Tente novamente em instantes.',
      e.campos ?? [],
      e.detalhes,
    );
  }
  return dados as T;
}

export const api = {
  get: <T>(caminho: string, opcoes?: Omit<Opcoes, 'corpo'>) => chamarApi<T>('GET', caminho, opcoes),
  post: <T>(caminho: string, corpo?: unknown, opcoes?: Omit<Opcoes, 'corpo'>) => chamarApi<T>('POST', caminho, { ...opcoes, corpo }),
  put: <T>(caminho: string, corpo?: unknown, opcoes?: Omit<Opcoes, 'corpo'>) => chamarApi<T>('PUT', caminho, { ...opcoes, corpo }),
  patch: <T>(caminho: string, corpo?: unknown, opcoes?: Omit<Opcoes, 'corpo'>) => chamarApi<T>('PATCH', caminho, { ...opcoes, corpo }),
  delete: <T>(caminho: string, opcoes?: Omit<Opcoes, 'corpo'>) => chamarApi<T>('DELETE', caminho, opcoes),
};
