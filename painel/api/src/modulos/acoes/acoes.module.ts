import { Global, Module } from '@nestjs/common';
import { AcoesApiService } from './application/api/acoes-api.service';
import { AcoesApi } from './application/api/acoes.api';
import { ACAO_LOG_REPOSITORIO } from './application/ports/acao-log-repositorio.port';
import { ATIVIDADE_AGENTES_REPOSITORIO } from './application/ports/atividade-agentes-repositorio.port';
import { CRM_VINCULO_REPOSITORIO } from './application/ports/crm-vinculo-repositorio.port';
import { RegistroConsultaSnapshotTeste } from './application/ports/consulta-snapshot-teste.port';
import { EstrategiaAcaoFactory } from './application/estrategias/estrategia-acao';
import { ExecutarAcaoUseCase } from './application/use-cases/executar-acao.use-case';
import { ListarActionLogsUseCase } from './application/use-cases/listar-action-logs.use-case';
import { AcaoLogPrismaRepository } from './infrastructure/repositories/acao-log.prisma-repository';
import { AtividadeAgentesPrismaRepository } from './infrastructure/repositories/atividade-agentes.prisma-repository';
import { CrmVinculoPrismaRepository } from './infrastructure/repositories/crm-vinculo.prisma-repository';
import { AcoesInternasController } from './presentation/controllers/acoes-internas.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [AcoesInternasController],
  providers: [
    EstrategiaAcaoFactory,
    ExecutarAcaoUseCase,
    ListarActionLogsUseCase,
    RegistroConsultaSnapshotTeste,
    AcaoLogPrismaRepository,
    { provide: ACAO_LOG_REPOSITORIO, useExisting: AcaoLogPrismaRepository },
    AtividadeAgentesPrismaRepository,
    { provide: ATIVIDADE_AGENTES_REPOSITORIO, useExisting: AtividadeAgentesPrismaRepository },
    CrmVinculoPrismaRepository,
    { provide: CRM_VINCULO_REPOSITORIO, useExisting: CrmVinculoPrismaRepository },
    AcoesApiService,
    { provide: AcoesApi, useExisting: AcoesApiService },
  ],
  exports: [AcoesApi],
})
export class AcoesModule {}
