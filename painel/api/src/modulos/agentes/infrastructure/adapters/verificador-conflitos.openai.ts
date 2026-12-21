import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import type { ResultadoVerificacao, VerificadorConflitos } from '../../application/ports/verificador-conflitos.port';
import { ErroChecagem, type EntradaChecagem } from '../../domain/services/checagem-conflito';
import { ESQUEMA_RESPOSTA_CHECAGEM, INSTRUCAO_CHECAGEM, mensagemDoUsuario } from '../../domain/services/instrucao-checagem';

/** Chamada HTTP trocável nos testes (sem rede). */
export type Requisitor = (url: string, init: RequestInit) => Promise<Response>;
export const REQUISITOR_VERIFICADOR_CONFLITOS = Symbol('REQUISITOR_VERIFICADOR_CONFLITOS');

const URL_CHAT = 'https://api.openai.com/v1/chat/completions';
/** Saída curta: no máximo 10 conflitos de uma frase de 300 caracteres. */
const MAX_TOKENS_SAIDA = 800;

/**
 * Verificador real: uma chamada ao chat da OpenAI com saída estruturada, sem nova tentativa. A chave é a de `chaveParaChecagem` (a da Upp quando a
 * empresa não tem) e só viaja no cabeçalho. Nada do corpo da resposta de erro é lido nem registrado: ele pode repetir trechos da pergunta.
 * PENDENTE: o id do modelo e os parâmetros que ele aceita (`temperature`, `reasoning_effort`) não foram confirmados; por isso não vão na chamada.
 */
@Injectable()
export class VerificadorConflitosOpenAi implements VerificadorConflitos {
  private readonly logger = new Logger(VerificadorConflitosOpenAi.name);

  constructor(
    @Inject(ProvedoresApi) private readonly provedores: ProvedoresApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    @Optional() @Inject(REQUISITOR_VERIFICADOR_CONFLITOS) private readonly requisitar: Requisitor = (url, init) => fetch(url, init),
  ) {}

  async verificar(ctx: ContextoAcesso, entrada: EntradaChecagem, sinal: AbortSignal): Promise<ResultadoVerificacao> {
    const { chave, provedorId } = await this.obterChave(ctx);
    const modelo = this.ambiente.CHECAGEM_CONFLITO_MODELO;
    const corpo = {
      model: modelo,
      max_completion_tokens: MAX_TOKENS_SAIDA,
      response_format: { type: 'json_schema', json_schema: ESQUEMA_RESPOSTA_CHECAGEM },
      messages: [
        { role: 'system', content: INSTRUCAO_CHECAGEM },
        { role: 'user', content: mensagemDoUsuario(entrada) },
      ],
    };

    let resposta: Response;
    try {
      resposta = await this.requisitar(URL_CHAT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: AbortSignal.any([sinal, AbortSignal.timeout(this.ambiente.CHECAGEM_CONFLITO_TIMEOUT_MS)]),
      });
    } catch (erro) {
      // Só o nome do erro decide: a mensagem de uma falha de rede pode trazer o endereço ou o cabeçalho.
      const nome = (erro as { name?: unknown } | null)?.name;
      throw new ErroChecagem(nome === 'TimeoutError' || nome === 'AbortError' ? 'TEMPO_ESGOTADO' : 'ERRO_PROVEDOR');
    }

    if (resposta.status === 401 || resposta.status === 403) {
      this.logger.warn(`A OpenAI recusou a chave na checagem de conflito (status ${resposta.status}, provedor ${provedorId ?? 'sem id'}).`);
      throw new ErroChecagem('CHAVE_RECUSADA');
    }
    if (!resposta.ok) throw new ErroChecagem('ERRO_PROVEDOR');

    let corpoResposta: unknown;
    try {
      corpoResposta = await resposta.json();
    } catch {
      throw new ErroChecagem('RESPOSTA_INVALIDA');
    }
    const conteudo = (corpoResposta as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices?.[0]?.message?.content;
    if (typeof conteudo !== 'string' || conteudo.trim() === '') throw new ErroChecagem('RESPOSTA_INVALIDA');
    let analisada: unknown;
    try {
      analisada = JSON.parse(conteudo);
    } catch {
      throw new ErroChecagem('RESPOSTA_INVALIDA');
    }
    const uso = (corpoResposta as { usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } }).usage;
    return {
      resposta: analisada,
      modo: 'REAL',
      modelo,
      tokensEntrada: inteiroOuZero(uso?.prompt_tokens),
      tokensSaida: inteiroOuZero(uso?.completion_tokens),
      provedorId,
    };
  }

  /** Sem chave (erro de regra do provedor, ou chave vazia): SEM_CHAVE e nenhuma chamada de rede. Outro erro sobe como está. */
  private async obterChave(ctx: ContextoAcesso): Promise<{ chave: string; provedorId: string | null }> {
    let achada: { modelo: string; chave: string | null; provedorId?: string | null };
    try {
      achada = await this.provedores.chaveParaChecagem(ctx);
    } catch (erro) {
      if (erro instanceof ErroAplicacao) throw new ErroChecagem('SEM_CHAVE');
      throw erro;
    }
    if (!achada.chave || achada.modelo !== 'text-embedding-3-small') throw new ErroChecagem('SEM_CHAVE');
    return { chave: achada.chave, provedorId: achada.provedorId ?? null };
  }
}

const inteiroOuZero = (valor: unknown): number => (typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : 0);
