import { Global, Module } from '@nestjs/common';
import { AuditoriaApiService } from './application/api/auditoria-api.service';
import { AuditoriaApi } from './application/api/auditoria.api';
import { AUDITORIA_REPOSITORIO } from './application/ports/auditoria-repositorio.port';
import { ListarAuditoriaUseCase } from './application/use-cases/listar-auditoria.use-case';
import { RegistrarAuditoriaUseCase } from './application/use-cases/registrar-auditoria.use-case';
import { AuditoriaEventosListener } from './infrastructure/adapters/auditoria-eventos.listener';
import { AuditoriaPrismaRepository } from './infrastructure/repositories/auditoria.prisma-repository';

@Global()
@Module({
  providers: [
    RegistrarAuditoriaUseCase,
    ListarAuditoriaUseCase,
    AuditoriaApiService,
    AuditoriaEventosListener,
    AuditoriaPrismaRepository,
    { provide: AUDITORIA_REPOSITORIO, useExisting: AuditoriaPrismaRepository },
    { provide: AuditoriaApi, useExisting: AuditoriaApiService },
  ],
  exports: [AuditoriaApi],
})
export class AuditoriaModule {}
