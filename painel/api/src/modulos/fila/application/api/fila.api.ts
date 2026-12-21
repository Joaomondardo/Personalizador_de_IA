import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EntradaJob, FiltroRepasse, GravacaoRepasse, InfoJob, JobEnfileirado, ResultadoCancelamento, ResumoFilaAgente } from '../../domain/job';

export { ErroJobPermanente, JobAdiado, MAX_TENTATIVAS } from '../../domain/job';
export type { EntradaJob, FiltroRepasse, GravacaoRepasse, InfoJob, JobEnfileirado, ResultadoCancelamento, ResumoFilaAgente } from '../../domain/job';

/**
 * O handler reentra em escopo de tenant do job (`ctx.escopo === 'tenant'`, papel SISTEMA).
 * Se lançar erro, o job é repetido com backoff até 5 tentativas; `ErroJobPermanente` falha de vez;
 * `JobAdiado` só espera, sem gastar tentativa.
 */
export type HandlerJob = (ctx: ContextoAcesso, payload: Record<string, unknown>, job: InfoJob) => Promise<void>;

export interface FilaApi {
  /**
   * Enfileira um job do tenant do contexto. Com `t`, entra na mesma transação do chamador
   * (some junto se houver rollback). Com `chaveIdempotencia` repetida devolve o job existente.
   */
  enfileirar(ctx: ContextoAcesso, entrada: EntradaJob, t?: TransacaoCtx): Promise<JobEnfileirado>;
  /** Registra o handler de um tipo de job. Chame em `onModuleInit`; um tipo tem um só handler. */
  registrar(tipo: string, handler: HandlerJob): void;
  /**
   * Há job pendente ou em execução, criado depois de `criadoApos`, para esta conversa (campo `conversaId` do payload), fora os tipos
   * excluídos? Serve para saber se já existe atividade mais nova na conversa. Só lê o tenant do contexto.
   */
  existeAtividadeNaConversa(ctx: ContextoAcesso, conversaId: string, criadoApos: Date, excluirTipos?: string[]): Promise<boolean>;
  /**
   * Cancela a fila PENDENTE de um agente da empresa do contexto (sem tocar o que já está EXECUTANDO) e devolve a contagem por tipo
   * de job. O texto sensível dos jobs cancelados é apagado. Com `t`, entra na transação do chamador (some junto no rollback).
   */
  cancelarPendentes(ctx: ContextoAcesso, filtro: { agenteId: string }, t?: TransacaoCtx): Promise<ResultadoCancelamento>;
  /** Quantos jobs do agente esperam, quantos rodam e desde quando o mais antigo espera. */
  resumirFilaDoAgente(ctx: ContextoAcesso, filtro: { agenteId: string }, t?: TransacaoCtx): Promise<ResumoFilaAgente>;
  /**
   * Existe job de `tipo`, em qualquer status, para esta conversa, criado depois do job de chave `chaveReferencia`? Jobs de
   * reprocesso (payload com `tentativaReprocesso`) não contam. Só lê o tenant do contexto.
   */
  existeJobMaisNovoNaConversa(ctx: ContextoAcesso, filtro: { tipo: string; conversaId: string; chaveReferencia: string }): Promise<boolean>;
  /**
   * Versão em lote de `existeJobMaisNovoNaConversa` (uma só consulta para a página): devolve as `chaveReferencia` cuja conversa
   * já tem job de `tipo` mais novo. Mesmas regras (qualquer status, reprocessos não contam, só o tenant do contexto).
   */
  chavesComJobMaisNovoNaConversa(ctx: ContextoAcesso, filtro: { tipo: string; itens: Array<{ conversaId: string; chaveReferencia: string }> }): Promise<Set<string>>;
  /** Espera a vez de chamar um canal externo: no máximo `rps` chamadas por segundo para a chave. */
  limitarTaxa(chave: string, rps: number): Promise<void>;
  /**
   * Lê UM campo (`caminho`, ex.: ['contato', 'telefone']) do payload do job EXECUTANDO de `tipo` para este agente e esta conversa, na
   * empresa do contexto; `null` se não há job em execução ou o campo não existe (por exemplo, já apagado). Serve para a ação em
   * curso achar um dado sensível que o payload guarda só enquanto o job roda (os campos sensíveis são apagados ao concluir).
   */
  lerCampoDoJobEmExecucao(ctx: ContextoAcesso, filtro: { tipo: string; agenteId: string; conversaId: string; caminho: string[] }): Promise<string | null>;
  /**
   * Agrupamento de mensagens seguidas: trava o job PENDENTE mais novo da conversa que casa com o filtro e, numa transação só, grava
   * nele e no job atual o que `montar` decidir. Devolve o id do alvo, ou `null` sem gravar nada (sem alvo, alvo já em execução, ou
   * `montar` desistiu). Se o job atual não estiver mais EXECUTANDO nesta tentativa, lança e nada é gravado.
   */
  repassarAoJobMaisNovo(ctx: ContextoAcesso, filtro: FiltroRepasse, montar: (payloadAlvo: Record<string, unknown>) => GravacaoRepasse | null): Promise<string | null>;
}

export const FilaApi = Symbol('FilaApi');
