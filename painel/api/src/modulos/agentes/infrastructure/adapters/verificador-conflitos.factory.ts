import type { Provider } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { ProvedoresApi } from '../../../provedores/application/api/provedores.api';
import { VERIFICADOR_CONFLITOS, type VerificadorConflitos } from '../../application/ports/verificador-conflitos.port';
import { VerificadorConflitosDemonstracao } from './verificador-conflitos.demonstracao';
import { VerificadorConflitosOpenAi, type Requisitor } from './verificador-conflitos.openai';

/** Em demonstração: o adaptador sem rede e sem chave, e `ProvedoresApi` nem é tocada. Fora dela: o real. */
export function criarVerificador(ambiente: Ambiente, provedores: ProvedoresApi, requisitar?: Requisitor): VerificadorConflitos {
  if (ambiente.MODO_DEMONSTRACAO) return new VerificadorConflitosDemonstracao();
  return new VerificadorConflitosOpenAi(provedores, ambiente, requisitar);
}

export const verificadorConflitosProvider: Provider = {
  provide: VERIFICADOR_CONFLITOS,
  useFactory: (ambiente: Ambiente, provedores: ProvedoresApi) => criarVerificador(ambiente, provedores),
  inject: [AMBIENTE, ProvedoresApi],
};
