/** Máximo de execuções de um job antes de ir para FALHOU (docs/architecture.md, seção 8). */
export const MAX_TENTATIVAS = 5;
/** 0 é a mais alta (resposta ao contato); ingestão usa 5. */
export const PRIORIDADE_PADRAO = 5;
export const PRIORIDADE_MIN = 0;
export const PRIORIDADE_MAX = 9;

/** `CANCELADO`: tirado da fila antes de rodar (ex.: o webhook do agente foi trocado). Não é falha: não emite `fila.job_falhou`. */
export type StatusJob = 'PENDENTE' | 'EXECUTANDO' | 'CONCLUIDO' | 'FALHOU' | 'CANCELADO';

export interface EntradaJob {
  /** Ex.: `conhecimento.processar_item`, `atendimento.processar`, `canais.enviar_mensagem`, `teste.executar`. */
  tipo: string;
  payload: Record<string, unknown>;
  /** 0 (mais urgente) a 9. Padrão 5. */
  prioridade?: number;
  /** Não executar antes deste instante (atraso de envio, retry). */
  executarApos?: Date;
  /** Evita duplicar o job (ex.: id da mensagem do webhook). Único por tenant. */
  chaveIdempotencia?: string;
  /**
   * Chaves de primeiro nível do `payload` com dado sensível (texto de mensagem, nome, telefone). Valem enquanto o job
   * pode ser repetido; ao CONCLUIR ou FALHAR de vez a fila remove essas chaves do `payload` guardado.
   */
  camposSensiveis?: string[];
  /**
   * Agente a que o job pertence (permite cancelar a fila de um agente). Ausente: herda o agente do job em execução, se houver;
   * `null`: o job não é de agente nenhum, mesmo enfileirado de dentro de um job de agente.
   */
  agenteId?: string | null;
}

export interface JobEnfileirado {
  id: string;
  /** `true` quando a chave de idempotência já existia: nada novo foi criado. */
  duplicado: boolean;
}

export interface JobReivindicado {
  id: string;
  tenantId: string;
  tipo: string;
  payload: Record<string, unknown>;
  /** Já inclui a execução atual (1 na primeira vez). */
  tentativas: number;
  prioridade: number;
}

/** Job abandonado (lease vencido) que o worker devolveu à fila ou deu como FALHOU. */
export interface JobExpirado {
  id: string;
  tenantId: string;
  tipo: string;
  tentativas: number;
  falhou: boolean;
  /** Só quando `falhou`: o payload SEM os campos sensíveis (apagados na mesma gravação). */
  payloadResidual?: Record<string, unknown>;
}

/** Jobs do agente que a fila cancelou (`cancelarPendentes`), por tipo, e quantos já estavam em execução (esses não são tocados). */
export interface ResultadoCancelamento {
  porTipo: Record<string, number>;
  total: number;
  emExecucao: number;
}

/** Retrato da fila de um agente: o que ainda espera, o que está rodando e desde quando o mais antigo espera. */
export interface ResumoFilaAgente {
  pendentes: number;
  emExecucao: number;
  maisAntigaEm: Date | null;
}

export interface InfoJob {
  id: string;
  tipo: string;
  tentativa: number;
}

/**
 * Repasse para o job mais novo da conversa (agrupamento de mensagens seguidas). O alvo é o job PENDENTE de `tipo`, do mesmo agente e da
 * mesma conversa, criado depois do job atual, cujo payload contém `contem` (comparação `@>` do jsonb) e que não é reprocesso.
 */
export interface FiltroRepasse {
  /** O job em execução que repassa: precisa continuar EXECUTANDO nesta `tentativa` (token de lease), senão nada é gravado. */
  jobAtualId: string;
  tentativa: number;
  tipo: string;
  agenteId: string;
  conversaId: string;
  contem: Record<string, unknown>;
}

/** O que gravar, decidido a partir do payload do alvo já travado. `null` desiste sem gravar nada. */
export interface GravacaoRepasse {
  /** Chaves de primeiro nível que substituem as do payload do alvo. */
  alvo: Record<string, unknown>;
  /** O alvo roda no máximo neste instante (nunca é adiado: vale o menor entre o atual e este). */
  executarAte: Date;
  /** Chaves do payload do alvo que passam a ser sensíveis (somadas às que ele já tinha). */
  sensiveis: string[];
  /** Chaves de primeiro nível gravadas no payload do job atual, na mesma transação (a marca de que ele já repassou). */
  atual: Record<string, unknown>;
}

/** O handler lança isto para falhar de vez, sem novas tentativas (ex.: payload inválido). */
export class ErroJobPermanente extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroJobPermanente';
  }
}

/**
 * O handler ainda não pode rodar este job (ex.: todas as vagas de um recurso ocupadas). Não é falha: o job volta a esperar por `esperaMs`,
 * sem gastar tentativa, sem erro gravado e sem ocupar uma vaga da fila. Lance antes de qualquer efeito.
 */
export class JobAdiado extends Error {
  constructor(readonly esperaMs: number) {
    super('Job adiado');
    this.name = 'JobAdiado';
  }
}
