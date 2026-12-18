import { Inject, Injectable, Logger, type OnApplicationBootstrap, type BeforeApplicationShutdown } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { registrarDrenagem } from '../../../../compartilhado/infrastructure/encerramento';
import { ProcessarFilaUseCase } from '../../application/use-cases/processar-fila.use-case';

const CONCORRENCIA = 4;
/** Teto da espera pelos jobs em andamento no desligamento (o orquestrador costuma dar 30 s antes do SIGKILL). */
const TEMPO_DRENAGEM_MS = 25_000;

/**
 * Consumidor da fila no mesmo processo do painel-api, fora do ciclo de requisição.
 * Polling interno (JOBS_INTERVALO_MS) sobre a tabela `jobs`; desligado com WORKER_ATIVO=false.
 * No desligamento (SIGTERM/SIGINT com enableShutdownHooks) para de reivindicar, espera o ciclo em andamento
 * e os jobs em voo, e só então libera o banco (a drenagem também é chamada pelo PrismaService antes de desconectar).
 */
@Injectable()
export class RunnerFila implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger('RunnerFila');
  private readonly emVoo = new Set<Promise<void>>();
  private timer?: NodeJS.Timeout;
  private cicloAtual?: Promise<void>;
  private drenagem?: Promise<void>;
  private parado = false;

  constructor(
    private readonly processar: ProcessarFilaUseCase,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {
    registrarDrenagem('runner-fila', () => this.drenar());
  }

  onApplicationBootstrap(): void {
    if (!this.ambiente.WORKER_ATIVO) {
      this.logger.log('Worker desligado (WORKER_ATIVO=false).');
      return;
    }
    this.agendar(0);
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.drenar();
  }

  /** Idempotente: para o claim, espera o ciclo em andamento e os jobs em voo (com teto de tempo). */
  drenar(): Promise<void> {
    this.drenagem ??= this.executarDrenagem();
    return this.drenagem;
  }

  private async executarDrenagem(): Promise<void> {
    this.parado = true;
    if (this.timer) clearTimeout(this.timer);
    const espera = (async () => {
      await this.cicloAtual?.catch(() => undefined);
      await Promise.allSettled([...this.emVoo]);
    })();
    let expirou = false;
    const limite = new Promise<void>((ok) => setTimeout(() => ((expirou = true), ok()), TEMPO_DRENAGEM_MS).unref());
    await Promise.race([espera, limite]);
    if (expirou) this.logger.warn(`Desligando com ${this.emVoo.size} job(s) ainda em execução; o lease os devolve à fila.`);
  }

  private agendar(ms: number): void {
    if (this.parado) return;
    this.timer = setTimeout(() => {
      this.cicloAtual = this.ciclo();
    }, ms);
  }

  private async ciclo(): Promise<void> {
    let encheu = false;
    try {
      const livres = CONCORRENCIA - this.emVoo.size;
      const jobs = this.parado ? [] : await this.processar.reivindicar(livres);
      for (const job of jobs) {
        const execucao: Promise<void> = this.processar
          .executarJob(job)
          .catch((erro: unknown) => this.logger.error(`Falha ao registrar o resultado do job ${job.id}`, erro instanceof Error ? erro.stack : String(erro)))
          .finally(() => this.emVoo.delete(execucao));
        this.emVoo.add(execucao);
      }
      encheu = livres > 0 && jobs.length === livres;
    } catch (erro) {
      this.logger.error('Falha no ciclo da fila', erro instanceof Error ? erro.stack : String(erro));
    } finally {
      // Se o lote veio cheio, há mais trabalho: não espera o intervalo.
      this.agendar(encheu ? 0 : this.ambiente.JOBS_INTERVALO_MS);
    }
  }
}
