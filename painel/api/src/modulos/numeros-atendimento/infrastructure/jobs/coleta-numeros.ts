import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { registrarDrenagem } from '../../../../compartilhado/infrastructure/encerramento';
import { HabilidadesEmUsoApi } from '../../../agentes/application/api/habilidades-em-uso.api';
import { ColetarNumerosUseCase } from '../../application/use-cases/coletar-numeros.use-case';

/** Chave da habilidade "Ler os números do atendimento" (parte B da D4). Sem agente com ela ligada, nada é lido. */
export const HABILIDADE_NUMEROS = 'ler_numeros_atendimento';
const RELOGIO_MS = 60_000;

/**
 * Coleta dos números do atendimento (PR D4). O relógio passa de minuto em minuto; quem decide se já é hora é o caso de uso, pelo que está
 * gravado, então reiniciar a API não repete coleta e uma habilidade recém-ligada tem a primeira leitura em cerca de um minuto. Uma empresa por
 * vez. Só com o worker ativo e com COLETA_NUMEROS_ATIVA, que nasce desligada fora da demonstração.
 */
@Injectable()
export class ColetaNumeros implements OnApplicationBootstrap {
  private readonly logger = new Logger('ColetaNumeros');
  private readonly parada = new AbortController();
  private emAndamento: Promise<void> | null = null;

  constructor(
    private readonly coletar: ColetarNumerosUseCase,
    @Inject(HabilidadesEmUsoApi) private readonly habilidades: HabilidadesEmUsoApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.ambiente.WORKER_ATIVO || !this.ambiente.COLETA_NUMEROS_ATIVA) return;
    const relogio = setInterval(() => {
      this.emAndamento ??= this.passar().finally(() => { this.emAndamento = null; });
    }, RELOGIO_MS);
    relogio.unref();
    // Antes de o banco desconectar: a coleta em curso para na próxima página e não grava nada pela metade.
    registrarDrenagem('coleta-numeros', async () => {
      clearInterval(relogio);
      this.parada.abort();
      await this.emAndamento;
    });
  }

  private async passar(): Promise<void> {
    const sistema = ContextoAcesso.sistema('coleta-numeros');
    let empresas: string[];
    try {
      empresas = await this.habilidades.empresasCom(sistema, HABILIDADE_NUMEROS);
    } catch (erro) {
      this.logger.error(`Não foi possível listar as empresas da coleta (${erro instanceof Error ? erro.name : 'erro'}).`);
      return;
    }
    for (const tenantId of empresas) {
      if (this.parada.signal.aborted) return;
      try {
        await this.coletar.executar(sistema.paraTenant(tenantId), this.parada.signal);
      } catch (erro) {
        // Só o nome: a mensagem pode trazer dado.
        this.logger.error(`Coleta dos números da empresa ${tenantId} não foi gravada (${erro instanceof Error ? erro.name : 'erro'}).`);
      }
    }
  }
}
