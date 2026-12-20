import { Inject, Injectable, Optional } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import type { LeitorImagem, LeituraImagem, MidiaLida } from '../../application/ports/leitor-imagem.port';
import { ErroProcessamento } from '../../domain/erros-item';
import { MARCA_SEM_CONTEUDO, PROMPT_LEITURA } from '../../domain/prompt-leitura';
export { MARCA_SEM_CONTEUDO, PROMPT_LEITURA };
import { erroChaveRecusada, type OrigemChave } from '../chave-recusada';
import { MENSAGEM_SEM_TEXTO, MENSAGEM_VISAO_SEM_CHAVE_PROPRIA, MODELO_OPENAI } from '../../domain/tipos';

const URL_CHAT = 'https://api.openai.com/v1/chat/completions';
const MAX_TOKENS_SAIDA = 8000;

type Requisitor = (url: string, init: RequestInit) => Promise<Response>;
export const REQUISITOR_LEITOR_IMAGEM = Symbol('REQUISITOR_LEITOR_IMAGEM');

/** Chat completions da OpenAI com imagem ou PDF em base64. A chave é a do provedor OpenAI cadastrado (a mesma dos embeddings) e nunca é logada. */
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

  async lerTexto(ctx: ContextoAcesso, conteudo: Buffer, midia: MidiaLida): Promise<LeituraImagem> {
    const { chave, origem } = await this.chave(ctx);
    const dados = `data:${midia};base64,${conteudo.toString('base64')}`;
    const arquivo = midia === 'application/pdf' ? { type: 'file', file: { filename: 'documento.pdf', file_data: dados } } : { type: 'image_url', image_url: { url: dados, detail: 'high' } };
    let resposta: Response;
    try {
      resposta = await this.requisitar(URL_CHAT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.ambiente.MODELO_VISAO_DOCUMENTOS,
          max_completion_tokens: MAX_TOKENS_SAIDA,
          messages: [
            { role: 'system', content: PROMPT_LEITURA },
            { role: 'user', content: [{ type: 'text', text: 'Transcreva este arquivo.' }, arquivo] },
          ],
        }),
        signal: AbortSignal.timeout(this.ambiente.VISAO_TIMEOUT_MS),
      });
    } catch {
      throw new ErroProcessamento('Não foi possível falar com o provedor de IA agora. Vamos tentar de novo.', true);
    }
    if (resposta.status === 401 || resposta.status === 403) throw erroChaveRecusada(resposta.status, origem, 'leitura de imagem');
    if (resposta.status === 429 || resposta.status >= 500) {
      throw new ErroProcessamento('O provedor de IA está sobrecarregado agora. Vamos tentar de novo.', true);
    }
    if (!resposta.ok) {
      throw new ErroProcessamento('O provedor de IA não conseguiu ler este arquivo. Ele pode estar corrompido, ter páginas demais (o limite é 100) ou ser grande demais.', false);
    }
    const corpo = (await resposta.json().catch(() => null)) as { choices?: Array<{ message?: { content?: unknown; refusal?: unknown } }>; usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } } | null;
    const mensagem = corpo?.choices?.[0]?.message;
    if (mensagem?.refusal) throw new ErroProcessamento('O provedor de IA recusou ler este arquivo.', false);
    const texto = typeof mensagem?.content === 'string' ? mensagem.content.trim() : '';
    if (!texto || texto === MARCA_SEM_CONTEUDO) throw new ErroProcessamento(MENSAGEM_SEM_TEXTO, false);
    // O texto lido vira trecho do agente: o motor delimita como dado externo, e aqui os marcadores não passam.
    const inteiro = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    return {
      texto: texto.replaceAll('<<<', '‹‹‹').replaceAll('>>>', '›››'),
      modelo: this.ambiente.MODELO_VISAO_DOCUMENTOS,
      tokensEntrada: inteiro(corpo?.usage?.prompt_tokens),
      tokensSaida: inteiro(corpo?.usage?.completion_tokens),
    };
  }

  private async chave(ctx: ContextoAcesso): Promise<{ chave: string; origem: OrigemChave }> {
    try {
      // Só a chave OpenAI da própria empresa: a leitura por IA custa por arquivo e não usa a chave da Upp.
      const r = await this.provedores.chaveProprioParaVisao(ctx);
      if (r.modelo === MODELO_OPENAI && r.chave) return { chave: r.chave, origem: { provedorId: r.provedorId ?? null, chaveDaEmpresa: r.chaveDaEmpresa ?? true } };
    } catch (erro) {
      // Regra do provedor (sem chave, chave ilegível) é definitiva; banco e rede são transitórios.
      if (!(erro instanceof ErroAplicacao)) throw erro;
    }
    throw new ErroProcessamento(MENSAGEM_VISAO_SEM_CHAVE_PROPRIA);
  }
}
