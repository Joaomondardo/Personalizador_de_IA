import { ErroProcessamento } from '../../domain/erros-item';
import { MODELO_OPENAI } from '../../domain/tipos';
import type { EmbeddingStrategy } from '../../application/ports/embedding.port';

const URL_EMBEDDINGS = 'https://api.openai.com/v1/embeddings';
const TAMANHO_LOTE = 64;
const TEMPO_LIMITE_MS = 30_000;
const DIMENSOES = 1536;

type Requisitor = (url: string, init: RequestInit) => Promise<Response>;

/** `text-embedding-3-small` pela API REST da OpenAI, em lotes. A chave vem decifrada de `ProvedoresApi` e nunca é logada. */
export class EmbeddingOpenAiStrategy implements EmbeddingStrategy {
  readonly modelo = MODELO_OPENAI;

  constructor(
    private readonly chave: string,
    private readonly requisitar: Requisitor = (url, init) => fetch(url, init),
  ) {}

  async gerar(textos: string[]): Promise<number[][]> {
    const vetores: number[][] = [];
    for (let i = 0; i < textos.length; i += TAMANHO_LOTE) {
      vetores.push(...(await this.lote(textos.slice(i, i + TAMANHO_LOTE))));
    }
    return vetores;
  }

  private async lote(textos: string[]): Promise<number[][]> {
    let resposta: Response;
    try {
      resposta = await this.requisitar(URL_EMBEDDINGS, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODELO_OPENAI, input: textos, encoding_format: 'float' }),
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      });
    } catch {
      throw new ErroProcessamento('Não foi possível falar com o provedor de IA agora. Vamos tentar de novo.', true);
    }
    if (resposta.status === 401 || resposta.status === 403) {
      throw new ErroProcessamento('O provedor de IA recusou a chave cadastrada. Revise a chave OpenAI da sua empresa em Provedores.', false);
    }
    if (resposta.status === 429 || resposta.status >= 500) {
      throw new ErroProcessamento('O provedor de IA está sobrecarregado agora. Vamos tentar de novo.', true);
    }
    if (!resposta.ok) throw new ErroProcessamento('O provedor de IA recusou o conteúdo deste item.', false);
    const corpo = (await resposta.json()) as { data?: Array<{ index: number; embedding: number[] }> };
    const dados = [...(corpo.data ?? [])].sort((a, b) => a.index - b.index);
    if (dados.length !== textos.length || dados.some((d) => d.embedding.length !== DIMENSOES)) {
      throw new ErroProcessamento('O provedor de IA devolveu uma resposta inesperada.', true);
    }
    return dados.map((d) => d.embedding);
  }
}
