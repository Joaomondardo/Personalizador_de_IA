import { Global, Module } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../compartilhado/infrastructure/ambiente';
import { FilaApi } from '../fila/application/api/fila.api';
import { CanaisApiService } from './application/api/canais-api.service';
import { AtendimentosCanalApi } from './application/api/atendimentos-canal.api';
import { CanaisApi } from './application/api/canais.api';
import { CANAL_FACTORY } from './application/ports/canal-factory.port';
import { LISTAR_EQUIPES } from './application/ports/listar-equipes.port';
import { LEITOR_ENVIOS_SIMULADOS } from './application/ports/envio-simulado.port';
import { EnfileirarEnvioUseCase } from './application/use-cases/enfileirar-envio.use-case';
import { EnviarMensagemUseCase } from './application/use-cases/enviar-mensagem.use-case';
import { ListarCatalogoCanalUseCase } from './application/use-cases/listar-catalogo-canal.use-case';
import { CatalogoCanalClienteController, CatalogoCanalUppController } from './presentation/controllers/catalogo-canal.controller';
import { ObterCredenciaisCanalUseCase } from './application/use-cases/obter-credenciais-canal.use-case';
import { ConsultarTelefoneSessaoUseCase } from './application/use-cases/consultar-telefone-sessao.use-case';
import { EquipesLocaisAdapter } from './infrastructure/adapters/equipes-locais.adapter';
import { EquipesUppchannelAdapter } from './infrastructure/adapters/uppchannel/equipes-uppchannel.adapter';
import { EquipesFactory } from './infrastructure/equipes.factory';
import { RegistroCanalSimulado } from './infrastructure/adapters/simulado/registro-simulado';
import { ClienteUppchannel } from './infrastructure/adapters/uppchannel/cliente-uppchannel';
import { AtendimentosCanalFactory } from './infrastructure/atendimentos-canal.factory';
import { CanalFactoryImpl } from './infrastructure/canal.factory';
import { SequenciaJobFalhouListener } from './infrastructure/adapters/job-falhou.listener';
import { RegistroJobsCanais } from './infrastructure/jobs/enviar-mensagem.job';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [CatalogoCanalClienteController, CatalogoCanalUppController],
  providers: [
    ListarCatalogoCanalUseCase,
    EquipesLocaisAdapter,
    EquipesUppchannelAdapter,
    EquipesFactory,
    { provide: LISTAR_EQUIPES, inject: [EquipesFactory], useFactory: (f: EquipesFactory) => f.obter() },
    EnfileirarEnvioUseCase,
    EnviarMensagemUseCase,
    ObterCredenciaisCanalUseCase,
    ConsultarTelefoneSessaoUseCase,
    RegistroCanalSimulado,
    { provide: LEITOR_ENVIOS_SIMULADOS, useExisting: RegistroCanalSimulado },
    {
      // Limite de chamadas à Uppchannel por empresa (UPPCHANNEL_RPS), controlado pela fila.
      provide: ClienteUppchannel,
      inject: [FilaApi, AMBIENTE],
      useFactory: (fila: FilaApi, ambiente: Ambiente) => new ClienteUppchannel((tenantId) => fila.limitarTaxa(`uppchannel:${tenantId}`, ambiente.UPPCHANNEL_RPS)),
    },
    CanalFactoryImpl,
    { provide: CANAL_FACTORY, useExisting: CanalFactoryImpl },
    RegistroJobsCanais,
    SequenciaJobFalhouListener,
    CanaisApiService,
    { provide: CanaisApi, useExisting: CanaisApiService },
    { provide: AtendimentosCanalApi, useClass: AtendimentosCanalFactory },
  ],
  exports: [CanaisApi, AtendimentosCanalApi],
})
export class CanaisModule {}
