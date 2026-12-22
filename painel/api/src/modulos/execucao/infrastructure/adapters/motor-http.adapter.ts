import { ErroMotor, type MotorPort } from '../../application/ports/motor.port';
import type { EntradaConsultaBase, SaidaMotorConsultaBase } from '../../domain/consulta-base';
import { type EntradaExecucao, PRAZO_FORMATADOR_S, type SaidaMotor, type SaudeMotor } from '../../domain/execucao';
import { lerRespostaConsultaBase, lerRespostaMotor, respostaSaudeSchema } from './motor-http.schema';

/** Folga sobre `tempo_limite_s` do manifesto (contrato, seção 2). */
export const FOLGA_TIMEOUT_S = 5;
const TEMPO_SAUDE_MS = 3_000;
const LIMITE_CORPO_BYTES = 2_000_000;

export interface ConfigMotorHttp {
  url: string;
  token: string;
}

type Fetch = typeof fetch;

/**
 * Adaptador HTTP do motor (fetch nativo). Uma tentativa por chamada: nunca repete (spec 6.7),
 * porque uma execução que já pediu ação não pode ser repetida. Não registra corpo nem cabeçalhos.
 */
export class MotorHttpAdapter implements MotorPort {
  constructor(
    private readonly config: ConfigMotorHttp,
    private readonly fetchFn: Fetch = fetch,
  ) {}

  async executar(entrada: EntradaExecucao, requestId: string): Promise<SaidaMotor> {
    const corpo: Record<string, unknown> = {
      tenant_id: entrada.tenantId,
      agente_id: entrada.agenteId,
      snapshot_id: entrada.snapshotId,
      modo: entrada.modo,
      conversa_id: entrada.conversaId,
      mensagem: entrada.mensagem,
      contato: { nome: entrada.contato.nome, telefone: entrada.contato.telefone },
    };
    if (entrada.agora) corpo.agora = entrada.agora;
    // Memória por contato: o motor escolhe a chave pelo manifesto. Só vai quando há id (nunca vazio).
    if (entrada.contatoId?.trim()) corpo.contato_id = entrada.contatoId.trim();
    // Dados atuais da empresa (P3): o motor troca os marcadores do prompt por eles. Nunca vão a log.
    // `fuso` (Frente H): o motor mostra a data e a hora atuais no fuso da empresa. Sem ele, o fuso do manifesto.
    if (entrada.empresa) {
      const empresa: Record<string, string> = { dados: entrada.empresa.dados, publico_alvo: entrada.empresa.publicoAlvo };
      if (entrada.empresa.fuso) empresa.fuso = entrada.empresa.fuso;
      if (entrada.empresa.nome) empresa.nome = entrada.empresa.nome;
      corpo.empresa = empresa;
    }

    // Com formatador, o motor pode usar até o prazo fixo dele DEPOIS do prazo do agente.
    const limiteMs = (entrada.tempoLimiteS + FOLGA_TIMEOUT_S + (entrada.comFormatador ? PRAZO_FORMATADOR_S : 0)) * 1000;
    let resposta: Response;
    let texto: string;
    try {
      resposta = await this.fetchFn(`${this.base()}/v1/executar`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.token}`,
          'X-Request-Id': requestId,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(corpo),
        // O timeout cobre a conexão e a leitura do corpo.
        signal: AbortSignal.timeout(limiteMs),
        redirect: 'error',
      });
      texto = await lerTexto(resposta);
    } catch (erro) {
      throw classificar(erro);
    }

    if (resposta.status !== 200) throw new ErroMotor('HTTP', `O motor respondeu HTTP ${resposta.status}.`);
    try {
      return lerRespostaMotor(JSON.parse(texto));
    } catch {
      throw new ErroMotor('FORA_DO_CONTRATO', 'A resposta do motor está fora do contrato.');
    }
  }

  /** Uma tentativa só. O corpo leva a pergunta do gestor: nunca é registrado, nem em erro. */
  async consultarBase(entrada: EntradaConsultaBase, requestId: string): Promise<SaidaMotorConsultaBase> {
    const corpo = {
      tenant_id: entrada.tenantId,
      revisao_id: entrada.revisaoId,
      pergunta: entrada.pergunta,
      provedor_id: entrada.provedorId,
      provedor_tipo: entrada.provedorTipo,
      modelo: entrada.modelo,
      esforco: entrada.esforco,
      temperatura: entrada.temperatura,
      limite_tokens_resposta: entrada.limiteTokensResposta,
      tempo_limite_s: entrada.tempoLimiteS,
    };
    let resposta: Response;
    let texto: string;
    try {
      resposta = await this.fetchFn(`${this.base()}/v1/consultar-base`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.config.token}`, 'X-Request-Id': requestId, 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        // O prazo do motor já cobre a consulta inteira; a folga deixa a resposta de falha dele chegar antes de desistirmos.
        signal: AbortSignal.timeout((entrada.tempoLimiteS + FOLGA_TIMEOUT_S) * 1000),
        redirect: 'error',
      });
      texto = await lerTexto(resposta);
    } catch (erro) {
      throw classificar(erro);
    }
    if (resposta.status !== 200) throw new ErroMotor('HTTP', `O motor respondeu HTTP ${resposta.status}.`);
    try {
      return lerRespostaConsultaBase(JSON.parse(texto));
    } catch {
      throw new ErroMotor('FORA_DO_CONTRATO', 'A resposta do motor está fora do contrato.');
    }
  }

  async saude(): Promise<SaudeMotor> {
    try {
      const r = await this.fetchFn(`${this.base()}/saude`, { signal: AbortSignal.timeout(TEMPO_SAUDE_MS), redirect: 'error' });
      if (r.status !== 200) return { disponivel: false, modo: null, detalhe: `O motor respondeu HTTP ${r.status}.` };
      const dados = respostaSaudeSchema.safeParse(JSON.parse(await lerTexto(r)));
      if (!dados.success || dados.data.status !== 'ok') return { disponivel: false, modo: null, detalhe: 'Resposta de saúde fora do contrato.' };
      return { disponivel: true, modo: dados.data.modo ?? null, detalhe: 'O motor está respondendo.' };
    } catch (erro) {
      const c = classificar(erro);
      return { disponivel: false, modo: null, detalhe: c.motivo === 'TEMPO_ESGOTADO' ? 'O motor não respondeu a tempo.' : 'O motor está fora do ar.' };
    }
  }

  private base(): string {
    return this.config.url.replace(/\/+$/, '');
  }
}

async function lerTexto(r: Response): Promise<string> {
  const texto = await r.text();
  if (texto.length > LIMITE_CORPO_BYTES) throw new ErroMotor('FORA_DO_CONTRATO', 'Resposta grande demais.');
  return texto;
}

function classificar(erro: unknown): ErroMotor {
  if (erro instanceof ErroMotor) return erro;
  const nome = erro instanceof Error ? erro.name : '';
  if (nome === 'TimeoutError' || nome === 'AbortError') return new ErroMotor('TEMPO_ESGOTADO', 'O motor não respondeu a tempo.');
  return new ErroMotor('INDISPONIVEL', 'O motor está fora do ar.');
}
