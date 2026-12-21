import { Global, Module } from '@nestjs/common';
import { HabilidadesApiService } from './application/api/habilidades-api.service';
import { HabilidadesApi } from './application/api/habilidades.api';
import { HABILIDADES_REPOSITORIO } from './application/ports/habilidades-repositorio.port';
import { AtualizarHabilidadeUseCase } from './application/use-cases/atualizar-habilidade.use-case';
import { HabilidadesDaEmpresaUseCase } from './application/use-cases/habilidades-da-empresa.use-case';
import { ListarCatalogoHabilidadesUseCase } from './application/use-cases/listar-catalogo-habilidades.use-case';
import { ListarHabilidadesUseCase } from './application/use-cases/listar-habilidades.use-case';
import { ValidarChavesUseCase } from './application/use-cases/validar-chaves.use-case';
import { HabilidadesPrismaRepository } from './infrastructure/repositories/habilidades.prisma-repository';
import { HabilidadesController } from './presentation/controllers/habilidades.controller';
import { HabilidadesUppController } from './presentation/controllers/habilidades-upp.controller';
import { TenantHabilidadesController } from './presentation/controllers/tenant-habilidades.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [HabilidadesController, TenantHabilidadesController, HabilidadesUppController],
  providers: [
    ListarHabilidadesUseCase,
    ListarCatalogoHabilidadesUseCase,
    HabilidadesDaEmpresaUseCase,
    ValidarChavesUseCase,
    AtualizarHabilidadeUseCase,
    HabilidadesApiService,
    HabilidadesPrismaRepository,
    { provide: HABILIDADES_REPOSITORIO, useExisting: HabilidadesPrismaRepository },
    { provide: HabilidadesApi, useExisting: HabilidadesApiService },
  ],
  exports: [HabilidadesApi],
})
export class HabilidadesModule {}
