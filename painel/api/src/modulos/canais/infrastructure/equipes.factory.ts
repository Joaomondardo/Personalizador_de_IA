import { Inject, Injectable } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import type { ListarEquipes } from '../application/ports/listar-equipes.port';
import { EquipesLocaisAdapter } from './adapters/equipes-locais.adapter';
import { EquipesUppchannelAdapter } from './adapters/uppchannel/equipes-uppchannel.adapter';

/** Escolhe a origem das equipes por `EQUIPES_FONTE` (`local` por padrão). */
@Injectable()
export class EquipesFactory {
  constructor(
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    private readonly locais: EquipesLocaisAdapter,
    private readonly uppchannel: EquipesUppchannelAdapter,
  ) {}

  obter(): ListarEquipes {
    return this.ambiente.EQUIPES_FONTE === 'uppchannel' ? this.uppchannel : this.locais;
  }
}
