import { Inject, Injectable, Logger, type BeforeApplicationShutdown, type OnApplicationBootstrap } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { NUMEROS_REPOSITORIO, type NumerosRepositorio } from '../../application/ports/numeros-repositorio.port';
import { ColetarNumerosUseCase } from '../../application/use-cases/coletar-numeros.use-case';
import { normalizarConfiguracao } from '../../domain/configuracao';

const MINUTO_MS = 60_000;

/**
 * De minuto em minuto, coleta as empresas que já passaram do intervalo (15 minutos por padrão), uma de cada vez. Só com o worker ativo e com
 * COLETA_NUMEROS_ATIVA, que fora da demonstração nasce desligada. Nada que falhe aqui derruba a API.
 */
@Injectable()
export class ColetaNumeros implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger('ColetaNumeros');
  private timer?: NodeJS.Timeout;
  private emAndamento = false;
  private encerrando = false;

  constructor(
    private readonly coletar: ColetarNumerosUseCase,
    @Inject(NUMEROS_REPOSITORIO) private readonly repo: NumerosRepositorio,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.ambiente.WORKER_ATIVO || !this.ambiente.COLETA_NUMEROS_ATIVA) return;
    void this.varrer();
    this.timer = setInterval(() => void this.varrer(), MINUTO_MS);
    this.timer.unref();
  }

  beforeApplicationShutdown(): void {
    this.encerrando = true;
    if (this.timer) clearInterval(this.timer);
  }

  private async varrer(): Promise<void> {
    if (this.emAndamento) return;
    this.emAndamento = true;
    try {
      const { intervaloColetaMinutos } = normalizarConfiguracao(await this.repo.lerConfiguracao());
      const antesDe = new Date(Date.now() - intervaloColetaMinutos * MINUTO_MS);
      // Em demonstração o canal é o simulado, que não usa token.
      for (const tenantId of await this.repo.empresasParaColetar({ exigirToken: !this.ambiente.MODO_DEMONSTRACAO, antesDe })) {
        if (this.encerrando) return;
        await this.coletar.executar(tenantId).catch((erro: unknown) => this.avisar(`Coleta da empresa ${tenantId} não registrada`, erro));
      }
    } catch (erro) {
      this.avisar('Não foi possível listar as empresas da coleta', erro);
    } finally {
      this.emAndamento = false;
    }
  }

  private avisar(texto: string, erro: unknown): void {
    this.logger.error(`${texto} (${erro instanceof Error ? erro.name : 'erro'}).`);
  }
}
