import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import type { ConteudoEmPartes } from '../../application/ports/armazenamento-upload.port';
import type { LeitorImagem, LeituraImagem, MidiaLida } from '../../application/ports/leitor-imagem.port';
import { ErroLeituraCobrada, ErroProcessamento } from '../../domain/erros-item';
import { MARCA_SEM_CONTEUDO, PROMPT_LEITURA } from '../../domain/prompt-leitura';
export { MARCA_SEM_CONTEUDO, PROMPT_LEITURA };
import { erroChaveRecusada, type OrigemChave } from '../chave-recusada';
import { MENSAGEM_LEITURA_CAIU, MENSAGEM_LEITURA_CORTADA, MENSAGEM_LEITURA_DEMOROU, MENSAGEM_SEM_TEXTO, MENSAGEM_VISAO_INDISPONIVEL, MODELO_OPENAI } from '../../domain/tipos';

const URL_CHAT = 'https://api.openai.com/v1/chat/completions';
const MAX_TOKENS_SAIDA = 8000;

type Requisitor = (url: string, init: RequestInit) => Promise<Response>;
export const REQUISITOR_LEITOR_IMAGEM = Symbol('REQUISITOR_LEITOR_IMAGEM');

/** Conexão que nem chegou a abrir: o provedor não recebeu o arquivo e nada foi pago. */
const SEM_CONEXAO = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

const prazoEstourado = (erro: unknown) => erro instanceof Error && (erro.name === 'TimeoutError' || erro.name === 'AbortError');
/** Prazo estourado ou conexão caída no meio: o provedor pode ter lido e cobrado o arquivo, então conta uma vez e não repete. */
const erroInterrompida = (erro: unknown) => new ErroLeituraCobrada(prazoEstourado(erro) ? MENSAGEM_LEITURA_DEMOROU : MENSAGEM_LEITURA_CAIU, false, null);

const ARQUIVO_AQUI = '<<<ARQUIVO>>>';

/**
 * Corpo em JSON com o arquivo em base64, lido do disco e gerado em partes durante o envio: 20 MB montados de uma vez viram mais de 100 MB (base64, JSON e
 * bytes da requisição) até a resposta chegar. O tamanho vai declarado, então o provedor recebe o mesmo pedido de sempre.
 */
function corpoEmPartes(molde: unknown, conteudo: ConteudoEmPartes): { tamanho: number; partes: AsyncIterable<Uint8Array> } {
  const [antes, depois] = JSON.stringify(molde).split(ARQUIVO_AQUI).map((t) => Buffer.from(t)) as [Buffer, Buffer];
  async function* partes() {
    yield antes;
    // Só múltiplos de 3 bytes viram base64 sem `=` no meio: o que sobra de uma parte vai para a seguinte.
    let sobra: Buffer = Buffer.alloc(0);
    for await (const parte of conteudo.partes()) {
      const bytes = sobra.length ? Buffer.concat([sobra, parte]) : parte;
      const inteiros = bytes.length - (bytes.length % 3);
      sobra = Buffer.from(bytes.subarray(inteiros));
      if (inteiros) yield Buffer.from(bytes.toString('base64', 0, inteiros), 'latin1');
    }
    if (sobra.length) yield Buffer.from(sobra.toString('base64'), 'latin1');
    yield depois;
  }
  return { tamanho: antes.length + Math.ceil(conteudo.tamanho / 3) * 4 + depois.length, partes: partes() };
}

const inteiro = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Chat completions da OpenAI com imagem ou PDF em base64. A chave é a da empresa, se houver, ou a da Upp (a mesma escolha dos embeddings) e nunca é logada. */
@Injectable()
export class LeitorImagemOpenAi implements LeitorImagem {
  constructor(
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    // Só os testes injetam outro requisitor; em produção o Nest não fornece o token e vale o `fetch`.
    @Optional() @Inject(REQUISITOR_LEITOR_IMAGEM) requisitar?: Requisitor,
  ) {
    this.requisitar = requisitar ?? ((url, init) => fetch(url, init));
  }

  private readonly requisitar: Requisitor;
  private readonly logger = new Logger('LeitorImagem');

  async lerTexto(ctx: ContextoAcesso, conteudo: ConteudoEmPartes, midia: MidiaLida): Promise<LeituraImagem> {
    const { chave, origem } = await this.chave(ctx);
    const dados = `data:${midia};base64,${ARQUIVO_AQUI}`;
    const arquivo = midia === 'application/pdf' ? { type: 'file', file: { filename: 'documento.pdf', file_data: dados } } : { type: 'image_url', image_url: { url: dados, detail: 'high' } };
    const corpoPedido = corpoEmPartes({
      model: this.ambiente.MODELO_VISAO_DOCUMENTOS,
      max_completion_tokens: MAX_TOKENS_SAIDA,
      messages: [
        { role: 'system', content: PROMPT_LEITURA },
        { role: 'user', content: [{ type: 'text', text: 'Transcreva este arquivo.' }, arquivo] },
      ],
    }, conteudo);
    let resposta: Response;
    try {
      resposta = await this.requisitar(URL_CHAT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json', 'Content-Length': String(corpoPedido.tamanho) },
        body: corpoPedido.partes as unknown as RequestInit['body'],
        duplex: 'half',
        signal: AbortSignal.timeout(this.ambiente.VISAO_TIMEOUT_MS),
      } as RequestInit);
    } catch (erro) {
      const causa = (erro as { cause?: { code?: unknown } } | null)?.cause;
      // AggregateError: o Node tentou todos os endereços do provedor e nenhum abriu (o código é só o da primeira falha).
      if (causa instanceof AggregateError || SEM_CONEXAO.has(String(causa?.code))) {
        throw new ErroProcessamento('Não foi possível falar com o provedor de IA agora. Vamos tentar de novo.', true);
      }
      throw erroInterrompida(erro);
    }
    if (resposta.status === 401 || resposta.status === 403) throw erroChaveRecusada(resposta.status, origem, 'leitura de imagem');
    if (resposta.status === 429 || resposta.status >= 500) {
      throw new ErroProcessamento('O provedor de IA está sobrecarregado agora. Vamos tentar de novo.', true);
    }
    if (!resposta.ok) {
      throw new ErroProcessamento('O provedor de IA não conseguiu ler este arquivo. Ele pode estar corrompido, ter páginas demais (o limite é 100) ou ser grande demais.', false);
    }
    const corpo = (await resposta.json().catch((erro: unknown) => {
      if (erro instanceof SyntaxError) return null; // chegou inteira, mas não é JSON
      throw erroInterrompida(erro);
    })) as { choices?: Array<{ finish_reason?: unknown; message?: { content?: unknown; refusal?: unknown } }>; usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } } | null;
    const consumo = corpo && {
      modelo: this.ambiente.MODELO_VISAO_DOCUMENTOS,
      tokensEntrada: inteiro(corpo.usage?.prompt_tokens),
      tokensSaida: inteiro(corpo.usage?.completion_tokens),
    };
    const mensagem = corpo?.choices?.[0]?.message;
    if (mensagem?.refusal) throw new ErroLeituraCobrada('O provedor de IA recusou ler este arquivo.', false, consumo);
    // Parou em MAX_TOKENS_SAIDA: o texto está incompleto, e repetir daria no mesmo.
    if (corpo?.choices?.[0]?.finish_reason === 'length') throw new ErroLeituraCobrada(MENSAGEM_LEITURA_CORTADA, false, consumo);
    const texto = typeof mensagem?.content === 'string' ? mensagem.content.trim() : '';
    if (!consumo || !texto || texto === MARCA_SEM_CONTEUDO) throw new ErroLeituraCobrada(MENSAGEM_SEM_TEXTO, false, consumo);
    // O texto lido vira trecho do agente: o motor delimita como dado externo, e aqui os marcadores não passam.
    return { texto: texto.replaceAll('<<<', '‹‹‹').replaceAll('>>>', '›››'), ...consumo };
  }

  private async chave(ctx: ContextoAcesso): Promise<{ chave: string; origem: OrigemChave }> {
    try {
      const r = await this.provedores.chaveParaVisao(ctx);
      if (r.modelo === MODELO_OPENAI && r.chave) return { chave: r.chave, origem: { provedorId: r.provedorId ?? null, chaveDaEmpresa: r.chaveDaEmpresa ?? true } };
    } catch (erro) {
      // Regra do provedor (sem chave, chave ilegível) é definitiva; banco e rede são transitórios.
      if (!(erro instanceof ErroAplicacao)) throw erro;
      // O cliente só vê "indisponível, fale com a Upp"; o motivo fica aqui, para a Upp.
      this.logger.warn(`Leitura de imagem sem chave utilizável: ${erro.codigo} (empresa ${ctx.tenantId}, ${ctx.requestId})`);
    }
    throw new ErroProcessamento(MENSAGEM_VISAO_INDISPONIVEL);
  }
}
