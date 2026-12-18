import { Inject, Injectable, Logger, type BeforeApplicationShutdown, type OnApplicationBootstrap } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { ExpurgarVencidosUseCase } from '../../application/use-cases/expurgar-vencidos.use-case';
import { INTERVALO_EXPURGO_MS } from '../../domain/prazos';

/**
 * Expurgo por prazo (P8) de hora em hora. Só com o worker ativo (WORKER_ATIVO), como o consumidor da fila: uma réplica sem worker
 * não varre o banco. Um atraso aqui só guarda a mais; o piso no banco impede apagar o recente.
 */
@Injectable()
export class ExpurgoRetencao implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger('ExpurgoRetencao');
  private timer?: NodeJS.Timeout;
  // Uma varredura lenta (acúmulo grande) não se sobrepõe à seguinte.
  private emAndamento = false;

  constructor(
    private readonly expurgo: ExpurgarVencidosUseCase,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.ambiente.WORKER_ATIVO) return;
    void this.varrer();
    this.timer = setInterval(() => void this.varrer(), INTERVALO_EXPURGO_MS);
    this.timer.unref();
  }

  beforeApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async varrer(): Promise<void> {
    if (this.emAndamento) return;
    this.emAndamento = true;
    try {
      await this.expurgo.executar();
    } catch (erro) {
      this.logger.error(`Não foi possível ler os prazos de retenção; expurgo adiado (${erro instanceof Error ? erro.name : 'erro'}).`);
    } finally {
      this.emAndamento = false;
    }
  }
}
