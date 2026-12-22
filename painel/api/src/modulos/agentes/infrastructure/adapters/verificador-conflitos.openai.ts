import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import type { ResultadoVerificacao, VerificadorConflitos } from '../../application/ports/verificador-conflitos.port';
import { ErroChecagem, type EntradaChecagem } from '../../domain/services/checagem-conflito';
import { RESERVA_RACIOCINIO } from '../../domain/services/estimativa-consumo';
import { ESQUEMA_RESPOSTA_CHECAGEM, INSTRUCAO_CHECAGEM, mensagemDoUsuario } from '../../domain/services/instrucao-checagem';

/** Chamada HTTP trocável nos testes (sem rede). */
export type Requisitor = (url: string, init: RequestInit) => Promise<Response>;
export const REQUISITOR_VERIFICADOR_CONFLITOS = Symbol('REQUISITOR_VERIFICADOR_CONFLITOS');

const URL_RESPOSTAS = 'https://api.openai.com/v1/responses';
/** O menor esforço que o `gpt-6-luna` tem no painel e que a régua usou com ele (`docs/regua/relatorios/02-grade-modelo-raciocinio.md`). */
const ESFORCO = 'low';
/** Texto da resposta: no máximo 10 conflitos, com uma frase de até 300 caracteres e os códigos dos itens. */
const TOKENS_DO_TEXTO = 1_200;
/** O teto da OpenAI conta raciocínio e texto. Sem a reserva (a mesma do motor), o modelo pode gastar tudo pensando e não responder. */
const MAX_TOKENS_SAIDA = TOKENS_DO_TEXTO + RESERVA_RACIOCINIO[ESFORCO]!;

/**
 * Verificador real: uma chamada à Responses API da OpenAI com saída estruturada, sem nova tentativa. A chave é a de `chaveParaChecagem` (a da Upp quando a
 * empresa não tem) e só viaja no cabeçalho. Nada do corpo da resposta de erro é lido nem registrado: ele pode repetir trechos da pergunta.
 * A chamada segue a do motor (`motor/motor/infrastructure/modelos_openai.py`), que já usa o `gpt-6-luna`: mesma API, esforço de raciocínio, sem
 * temperatura (modelo de raciocínio a recusa) e `store: false`, para as regras do cliente não ficarem guardadas na OpenAI.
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
      store: false,
      reasoning: { effort: ESFORCO },
      max_output_tokens: MAX_TOKENS_SAIDA,
      text: { format: { type: 'json_schema', ...ESQUEMA_RESPOSTA_CHECAGEM } },
      input: [
        { role: 'system', content: INSTRUCAO_CHECAGEM },
        { role: 'user', content: mensagemDoUsuario(entrada) },
      ],
    };

    let resposta: Response;
    try {
      resposta = await this.requisitar(URL_RESPOSTAS, {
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

    let corpoResposta: RespostaOpenAi | null;
    try {
      corpoResposta = (await resposta.json()) as RespostaOpenAi | null;
    } catch {
      throw new ErroChecagem('RESPOSTA_INVALIDA');
    }
    if (corpoResposta?.status === 'incomplete') {
      // Cortada pelo teto: o que veio não é a resposta inteira. O aviso separa este caso dos outros no log (o motivo gravado é o mesmo).
      this.logger.warn(`Checagem de conflito: a resposta veio incompleta (${corpoResposta.incomplete_details?.reason === 'max_output_tokens' ? 'teto de saída' : 'outro motivo'}).`);
      throw new ErroChecagem('RESPOSTA_INVALIDA');
    }
    const conteudo = textoDaResposta(corpoResposta);
    if (conteudo.trim() === '') throw new ErroChecagem('RESPOSTA_INVALIDA');
    let analisada: unknown;
    try {
      analisada = JSON.parse(conteudo);
    } catch {
      throw new ErroChecagem('RESPOSTA_INVALIDA');
    }
    const uso = corpoResposta?.usage;
    return {
      resposta: analisada,
      modo: 'REAL',
      modelo,
      tokensEntrada: inteiroOuZero(uso?.input_tokens),
      tokensSaida: inteiroOuZero(uso?.output_tokens),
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

/** Só o que é lido da Responses API. `output` traz o item de raciocínio antes da mensagem; recusa vem como parte `refusal`, sem texto. */
interface RespostaOpenAi {
  status?: unknown;
  incomplete_details?: { reason?: unknown } | null;
  output?: Array<{ type?: unknown; content?: Array<{ type?: unknown; text?: unknown }> }>;
  usage?: { input_tokens?: unknown; output_tokens?: unknown };
}

const textoDaResposta = (r: RespostaOpenAi | null): string =>
  (Array.isArray(r?.output) ? r.output : [])
    .filter((item) => item?.type === 'message' && Array.isArray(item.content))
    .flatMap((item) => item.content ?? [])
    .map((parte) => (parte?.type === 'output_text' && typeof parte.text === 'string' ? parte.text : ''))
    .join('');

const inteiroOuZero = (valor: unknown): number => (typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : 0);
