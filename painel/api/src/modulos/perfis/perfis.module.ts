import { Global, Module } from '@nestjs/common';
import { PerfisApiService } from './application/api/perfis-api.service';
import { PerfisApi } from './application/api/perfis.api';
import { PERFIS_REPOSITORIO } from './application/ports/perfis-repositorio.port';
import { AtualizarPerfilUseCase } from './application/use-cases/atualizar-perfil.use-case';
import { CriarPerfilUseCase } from './application/use-cases/criar-perfil.use-case';
import { DefinirEmpresasDoPerfilUseCase } from './application/use-cases/definir-empresas-do-perfil.use-case';
import { ListarPerfisUseCase } from './application/use-cases/listar-perfis.use-case';
import { ObterPerfilDetalheUseCase } from './application/use-cases/obter-perfil-detalhe.use-case';
import { ObterPerfilDisponivelUseCase } from './application/use-cases/obter-perfil-disponivel.use-case';
import { PerfisPrismaRepository } from './infrastructure/repositories/perfis.prisma-repository';
import { PerfisController } from './presentation/controllers/perfis.controller';
import { PerfisUppController } from './presentation/controllers/perfis-upp.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [PerfisController, PerfisUppController],
  providers: [
    ListarPerfisUseCase,
    ObterPerfilDetalheUseCase,
    ObterPerfilDisponivelUseCase,
    CriarPerfilUseCase,
    AtualizarPerfilUseCase,
    DefinirEmpresasDoPerfilUseCase,
    PerfisApiService,
    PerfisPrismaRepository,
    { provide: PERFIS_REPOSITORIO, useExisting: PerfisPrismaRepository },
    { provide: PerfisApi, useExisting: PerfisApiService },
  ],
  exports: [PerfisApi],
})
export class PerfisModule {}
