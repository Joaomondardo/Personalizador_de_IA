import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { redigirTexto } from '../../../../compartilhado/domain/redigir';
import { EmissorEventos } from '../../../../compartilhado/domain/emissor-eventos';
import { calcularAtrasoMs } from '../../domain/backoff';
import { eventoJobFalhou } from '../../domain/eventos/job-falhou';
import { ErroJobPermanente, JobAdiado, type JobReivindicado, MAX_TENTATIVAS } from '../../domain/job';
import { FILA_REPOSITORIO, type FilaRepositorio } from '../ports/fila-repositorio.port';
import { RegistroHandlers } from '../registro-handlers';
import { comAgenteDoJob } from '../services/agente-do-job';

/** Lease do worker: passado este tempo sem heartbeat, um job EXECUTANDO é considerado abandonado. */
const LEASE_MS = 10 * 60_000;
/** Renova o lease a cada terço dele: um handler longo (PDF grande, LLM lento) não perde o job. */
const HEARTBEAT_MS = LEASE_MS / 3;
const TENTATIVAS_CONCLUIR = 3;
const ESPERA_CONCLUIR_MS = 200;

export interface OpcoesFila {
  leaseMs?: number;
  heartbeatMs?: number;
  esperaConcluirMs?: number;
}
export const OPCOES_FILA = Symbol('OPCOES_FILA');

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

@Injectable()
export class ProcessarFilaUseCase {
  private readonly logger = new Logger('Fila');
  /** Escopo global só para o claim e para atualizar o estado do job; o handler roda no tenant do job. */
  private readonly ctxFila = ContextoAcesso.sistema('fila');
  private readonly leaseMs: number;
  private readonly heartbeatMs: number;
  private readonly esperaConcluirMs: number;

  constructor(
    @Inject(FILA_REPOSITORIO) private readonly repositorio: FilaRepositorio,
    private readonly handlers: RegistroHandlers,
    private readonly eventos: EmissorEventos,
    @Optional() @Inject(OPCOES_FILA) opcoes?: OpcoesFila,
  ) {
    this.leaseMs = opcoes?.leaseMs ?? LEASE_MS;
    this.heartbeatMs = opcoes?.heartbeatMs ?? HEARTBEAT_MS;
    this.esperaConcluirMs = opcoes?.esperaConcluirMs ?? ESPERA_CONCLUIR_MS;
  }

  async reivindicar(limite: number): Promise<JobReivindicado[]> {
    const tipos = this.handlers.tipos();
    if (!tipos.length || limite <= 0) return [];
    const expirados = await this.repositorio.recuperarExpirados(this.ctxFila, MAX_TENTATIVAS);
    for (const job of expirados.filter((j) => j.falhou)) {
      this.eventos.emitir(eventoJobFalhou({ tenantId: job.tenantId, jobId: job.id, tipo: job.tipo, tentativas: job.tentativas, erro: 'Tempo de execução esgotado', payloadResidual: job.payloadResidual }));
    }
    return this.repositorio.reivindicar(this.ctxFila, tipos, limite, this.leaseMs);
  }

  async executarJob(job: JobReivindicado): Promise<void> {
    const handler = this.handlers.obter(job.tipo);
    if (!handler) return; // não acontece: o claim só pega tipos registrados
    const pararHeartbeat = this.iniciarHeartbeat(job);
    let falha: { erro: unknown } | undefined;
    try {
      await comAgenteDoJob(job.payload, () =>
        handler(ContextoAcesso.doJob(job.tenantId, job.id), job.payload, {
          id: job.id,
          tipo: job.tipo,
          tentativa: job.tentativas,
        }),
      );
    } catch (erro) {
      falha = { erro };
    } finally {
      pararHeartbeat();
    }
    // O resultado é gravado FORA do try do handler: falhar ao marcar "concluído" nunca reexecuta um handler que deu certo.
    if (falha) await this.tratarFalha(job, falha.erro);
    else await this.concluir(job);
  }

  private iniciarHeartbeat(job: JobReivindicado): () => void {
    const timer = setInterval(() => {
      this.repositorio
        .estenderLease(this.ctxFila, job.id, job.tentativas, this.leaseMs)
        .then((ok) => {
          if (!ok) this.logger.warn(`Job ${job.id} (${job.tipo}) perdeu o lease: o resultado desta execução será ignorado.`);
        })
        .catch(() => this.logger.warn(`Não foi possível renovar o lease do job ${job.id}.`));
    }, this.heartbeatMs);
    timer.unref();
    return () => clearInterval(timer);
  }

  /**
   * Handler OK: tenta gravar `CONCLUIDO` algumas vezes. Se o banco continuar indisponível, o job fica
   * EXECUTANDO e o lease vencido o devolve à fila: por isso todo handler precisa ser idempotente.
   */
  private async concluir(job: JobReivindicado): Promise<void> {
    for (let i = 1; i <= TENTATIVAS_CONCLUIR; i++) {
      try {
        if (!(await this.repositorio.concluir(this.ctxFila, job.id, job.tentativas))) {
          this.logger.warn(`Job ${job.id} (${job.tipo}) já foi assumido por outra execução: conclusão ignorada.`);
        }
        return;
      } catch {
        if (i < TENTATIVAS_CONCLUIR) await dormir(this.esperaConcluirMs * i);
      }
    }
    this.logger.error(`Job ${job.id} (${job.tipo}) executou com sucesso, mas a conclusão não pôde ser gravada; o lease vencerá e o job pode rodar de novo.`);
  }

  private async tratarFalha(job: JobReivindicado, erro: unknown): Promise<void> {
    if (erro instanceof JobAdiado) {
      if (!(await this.repositorio.adiar(this.ctxFila, job.id, job.tentativas, new Date(Date.now() + erro.esperaMs)))) {
        this.logger.warn(`Job ${job.id} (${job.tipo}) já foi assumido por outra execução: adiamento ignorado.`);
      }
      return;
    }
    const texto = redigirTexto(erro instanceof Error ? `${erro.name}: ${erro.message}` : String(erro)).slice(0, 500);
    const definitiva = erro instanceof ErroJobPermanente || job.tentativas >= MAX_TENTATIVAS;
    if (definitiva) {
      // Só a execução vigente grava o desfecho e dispara o evento (uma execução antiga é ignorada).
      if (!(await this.repositorio.falhar(this.ctxFila, job.id, job.tentativas, texto))) {
        this.logger.warn(`Job ${job.id} (${job.tipo}) já foi assumido por outra execução: falha ignorada.`);
        return;
      }
      this.eventos.emitir(eventoJobFalhou({ tenantId: job.tenantId, jobId: job.id, tipo: job.tipo, tentativas: job.tentativas, erro: texto }));
      this.logger.warn(`Job ${job.id} (${job.tipo}) falhou de vez após ${job.tentativas} tentativa(s).`);
      return;
    }
    const atraso = calcularAtrasoMs(job.tentativas);
    if (!(await this.repositorio.reagendar(this.ctxFila, job.id, job.tentativas, new Date(Date.now() + atraso), texto))) {
      this.logger.warn(`Job ${job.id} (${job.tipo}) já foi assumido por outra execução: reagendamento ignorado.`);
      return;
    }
    this.logger.warn(`Job ${job.id} (${job.tipo}) falhou na tentativa ${job.tentativas}; nova tentativa em ${atraso} ms.`);
  }
}
