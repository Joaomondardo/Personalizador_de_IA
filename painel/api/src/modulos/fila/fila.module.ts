import { Global, Module } from '@nestjs/common';
import { FilaApiService } from './application/api/fila-api.service';
import { FilaApi } from './application/api/fila.api';
import { FILA_REPOSITORIO } from './application/ports/fila-repositorio.port';
import { RegistroHandlers } from './application/registro-handlers';
import { EnfileirarJobUseCase } from './application/use-cases/enfileirar-job.use-case';
import { ProcessarFilaUseCase } from './application/use-cases/processar-fila.use-case';
import { RunnerFila } from './infrastructure/jobs/runner-fila';
import { FilaPrismaRepository } from './infrastructure/repositories/fila.prisma-repository';

@Global()
@Module({
  providers: [
    RegistroHandlers,
    EnfileirarJobUseCase,
    ProcessarFilaUseCase,
    FilaApiService,
    RunnerFila,
    FilaPrismaRepository,
    { provide: FILA_REPOSITORIO, useExisting: FilaPrismaRepository },
    { provide: FilaApi, useExisting: FilaApiService },
  ],
  exports: [FilaApi],
})
export class FilaModule {}
