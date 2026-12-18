import { Inject, Injectable, Logger } from '@nestjs/common';
import { ErroValidacao } from '../../../compartilhado/domain/erros';
import { AMBIENTE, type Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import type { Canal, CanalFactory, TipoCanal } from '../domain/canal';
import { CanalSimulado } from './adapters/simulado/canal-simulado';
import { RegistroCanalSimulado } from './adapters/simulado/registro-simulado';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../compartilhado/domain/canal-gravado';
import { CanalUppChannel } from './adapters/uppchannel/canal-uppchannel';
import { ClienteUppChannel } from './adapters/uppchannel/cliente-uppchannel';

/** Fábrica de canais (Strategy por tipo). Em MODO_DEMONSTRACAO nenhuma chamada externa acontece. */
@Injectable()
export class CanalFactoryImpl implements CanalFactory {
  private readonly logger = new Logger('Canais');
  private readonly avisados = new Set<string>();
  private readonly canais: ReadonlyMap<TipoCanal, Canal>;
  private readonly simulado: Canal;

  constructor(
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    registro: RegistroCanalSimulado,
    cliente: ClienteUppChannel,
  ) {
    this.simulado = new CanalSimulado(registro);
    const uppchannel = new CanalUppChannel(cliente);
    // O valor gravado em `agents.canal_tipo` e o tipo `uppchannel` usam o mesmo adaptador.
    this.canais = new Map<TipoCanal, Canal>([
      ['simulado', this.simulado],
      ['uppchannel', uppchannel],
      [CANAL_UPPCHANNEL_GRAVADO, uppchannel],
    ]);
  }

  obter(tipo: TipoCanal): Canal {
    if (this.ambiente.MODO_DEMONSTRACAO) {
      if (tipo !== 'simulado' && !this.avisados.has(tipo)) {
        this.avisados.add(tipo);
        this.logger.warn(`Modo demonstração: o canal "${tipo}" foi substituído pelo canal simulado (nenhuma chamada externa).`);
      }
      return this.simulado;
    }
    const canal = this.canais.get(tipo);
    if (!canal) throw new ErroValidacao(`Canal desconhecido: ${String(tipo)}.`, [], 'CANAL_DESCONHECIDO');
    return canal;
  }
}
