import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { EntradaJob, FiltroRepasse, GravacaoRepasse, JobEnfileirado, JobExpirado, JobReivindicado, ResultadoCancelamento, ResumoFilaAgente } from '../../domain/job';

export interface FilaRepositorio {
  inserir(ctx: ContextoAcesso, tenantId: string, entrada: EntradaJob, t?: TransacaoCtx): Promise<JobEnfileirado>;
  /** Claim em escopo global com FOR UPDATE SKIP LOCKED; marca EXECUTANDO e conta a tentativa. */
  reivindicar(ctx: ContextoAcesso, tipos: string[], limite: number, leaseMs: number): Promise<JobReivindicado[]>;
  /**
   * As escritas de resultado só valem para a execução que as fez: filtram por `status = 'EXECUTANDO'` e pelo
   * número da tentativa (token de lease). Devolvem `false` quando a execução já foi substituída (lease
   * vencido e job reivindicado de novo): o resultado antigo é ignorado.
   */
  concluir(ctx: ContextoAcesso, jobId: string, tentativa: number): Promise<boolean>;
  reagendar(ctx: ContextoAcesso, jobId: string, tentativa: number, executarApos: Date, erro: string): Promise<boolean>;
  /** Volta a PENDENTE até `executarApos` e devolve a tentativa: o handler não chegou a trabalhar. */
  adiar(ctx: ContextoAcesso, jobId: string, tentativa: number, executarApos: Date): Promise<boolean>;
  falhar(ctx: ContextoAcesso, jobId: string, tentativa: number, erro: string): Promise<boolean>;
  /** Heartbeat: estende `bloqueado_ate` enquanto o handler roda. `false` se a execução foi substituída. */
  estenderLease(ctx: ContextoAcesso, jobId: string, tentativa: number, leaseMs: number): Promise<boolean>;
  /** Há job PENDENTE ou EXECUTANDO do tenant do contexto, criado depois de `criadoApos`, cujo payload tem esta `conversaId` (fora os tipos excluídos)? */
  existeAtividadeNaConversa(ctx: ContextoAcesso, conversaId: string, criadoApos: Date, excluirTipos: string[]): Promise<boolean>;
  /** Um campo do payload do job EXECUTANDO mais recente de `tipo` para o agente e a conversa (empresa do contexto); `null` se não houver. */
  lerCampoDoJobEmExecucao(ctx: ContextoAcesso, filtro: { tipo: string; agenteId: string; conversaId: string; caminho: string[] }): Promise<string | null>;
  /**
   * Numa transação: trava o job mais novo que casa com o filtro (FOR UPDATE), pergunta a `montar` o que gravar e grava no alvo e no
   * job atual. Devolve o id do alvo, ou `null` sem gravar nada (sem alvo, ou `montar` desistiu).
   */
  repassarAoJobMaisNovo(ctx: ContextoAcesso, filtro: FiltroRepasse, montar: (payloadAlvo: Record<string, unknown>) => GravacaoRepasse | null): Promise<string | null>;
  /**
   * Cancela os jobs PENDENTES do agente na empresa do contexto: status CANCELADO, campos sensíveis do payload apagados,
   * `erro` com o motivo. Não toca EXECUTANDO (só os conta). Com `t`, entra na transação do chamador.
   */
  cancelarPendentes(ctx: ContextoAcesso, agenteId: string, motivo: string, t?: TransacaoCtx): Promise<ResultadoCancelamento>;
  resumirDoAgente(ctx: ContextoAcesso, agenteId: string, t?: TransacaoCtx): Promise<ResumoFilaAgente>;
  /** Há job de `tipo` na conversa, em qualquer status, criado depois do job de `chaveReferencia` (reprocessos não contam)? */
  existeJobMaisNovoNaConversa(ctx: ContextoAcesso, tipo: string, conversaId: string, chaveReferencia: string): Promise<boolean>;
  /** Em lote: das `chaveReferencia` informadas, as que têm job de `tipo` mais novo na conversa respectiva (mesmas regras de `existeJobMaisNovoNaConversa`). */
  chavesComJobMaisNovoNaConversa(ctx: ContextoAcesso, tipo: string, itens: Array<{ conversaId: string; chaveReferencia: string }>): Promise<Set<string>>;
  /** Jobs EXECUTANDO com lease vencido (worker caiu) voltam para a fila ou vão para FALHOU. */
  recuperarExpirados(ctx: ContextoAcesso, maxTentativas: number): Promise<JobExpirado[]>;
}

export const FILA_REPOSITORIO = Symbol('FilaRepositorio');
