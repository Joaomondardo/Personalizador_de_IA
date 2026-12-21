import { Global, Module } from '@nestjs/common';
import { ProvedoresApiService } from './application/api/provedores-api.service';
import { ProvedoresApi } from './application/api/provedores.api';
import { RegistroConsultaUsoProvedor } from './application/ports/consulta-uso-provedor.port';
import { PROVEDORES_REPOSITORIO } from './application/ports/provedores-repositorio.port';
import { AtualizarProvedorUseCase } from './application/use-cases/atualizar-provedor.use-case';
import { ConsultarProvedoresUseCase } from './application/use-cases/consultar-provedores.use-case';
import { CriarProvedorUseCase } from './application/use-cases/criar-provedor.use-case';
import { ListarProvedoresUseCase } from './application/use-cases/listar-provedores.use-case';
import { RemoverProvedorUseCase } from './application/use-cases/remover-provedor.use-case';
import { ProvedoresPrismaRepository } from './infrastructure/repositories/provedores.prisma-repository';
import { ProvedoresDisponiveisController } from './presentation/controllers/provedores-disponiveis.controller';
import { ProvedoresUppController } from './presentation/controllers/provedores-upp.controller';
import { ProvedoresController } from './presentation/controllers/provedores.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [ProvedoresController, ProvedoresDisponiveisController, ProvedoresUppController],
  providers: [
    RegistroConsultaUsoProvedor,
    ListarProvedoresUseCase,
    CriarProvedorUseCase,
    AtualizarProvedorUseCase,
    RemoverProvedorUseCase,
    ConsultarProvedoresUseCase,
    ProvedoresApiService,
    ProvedoresPrismaRepository,
    { provide: PROVEDORES_REPOSITORIO, useExisting: ProvedoresPrismaRepository },
    { provide: ProvedoresApi, useExisting: ProvedoresApiService },
  ],
  exports: [ProvedoresApi],
})
export class ProvedoresModule {}
