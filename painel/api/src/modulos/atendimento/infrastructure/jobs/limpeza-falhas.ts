import { Inject, Injectable, Logger, type BeforeApplicationShutdown, type OnApplicationBootstrap } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { GuardaConversaEncerrada } from '../../application/services/guarda-conversa-encerrada';
import { FalhasMensagemUseCase } from '../../application/use-cases/falhas-mensagem.use-case';
import { INTERVALO_LIMPEZA_FALHAS_MS } from '../../domain/falha-mensagem';

/**
 * Apaga de hora em hora o texto cifrado das falhas de mensagem vencidas (24 h) e as linhas vencidas da guarda de conversa encerrada pelo agente. Só com o worker ativo (WORKER_ATIVO), como o
 * consumidor da fila: uma réplica sem worker não varre o banco. Listar as falhas também limpa a empresa, então um atraso aqui não
 * deixa texto visível, só guardado a mais.
 */
@Injectable()
export class LimpezaFalhas implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger('LimpezaFalhas');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly falhas: FalhasMensagemUseCase,
    private readonly guarda: GuardaConversaEncerrada,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.ambiente.WORKER_ATIVO) return;
    void this.limpar();
    this.timer = setInterval(() => void this.limpar(), INTERVALO_LIMPEZA_FALHAS_MS);
    this.timer.unref();
  }

  beforeApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async limpar(): Promise<void> {
    try {
      const n = await this.falhas.expirarVencidas();
      if (n > 0) this.logger.log(`${n} falha(s) de mensagem vencida(s): texto apagado.`);
    } catch (erro) {
      this.logger.error(`Não foi possível limpar as falhas vencidas (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
    try {
      const m = await this.guarda.apagarVencidas();
      if (m > 0) this.logger.log(`${m} conversa(s) encerrada(s) pelo agente com a guarda vencida: linha apagada.`);
    } catch (erro) {
      this.logger.error(`Não foi possível limpar a guarda de conversas encerradas (${erro instanceof Error ? erro.name : 'erro'}).`);
    }
  }
}
