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

/** O handler lança isto para falhar de vez, sem novas tentativas (ex.: payload inválido). */
export class ErroJobPermanente extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroJobPermanente';
  }
}
