import { Global, Module } from '@nestjs/common';
import { TempoRealApi } from './application/api/tempo-real.api';
import { HUB_TEMPO_REAL } from './application/ports/hub-tempo-real.port';
import { HubSse } from './infrastructure/adapters/hub-sse';
import { EventosController } from './presentation/controllers/eventos.controller';

@Global()
@Module({
  controllers: [EventosController],
  providers: [HubSse, { provide: TempoRealApi, useExisting: HubSse }, { provide: HUB_TEMPO_REAL, useExisting: HubSse }],
  exports: [TempoRealApi],
})
export class TempoRealModule {}
