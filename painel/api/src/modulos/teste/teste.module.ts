import { Global, Inject, Module, type OnModuleInit } from '@nestjs/common';
import { AcoesApi } from '../acoes/application/api/acoes.api';
import { TesteApiService } from './application/api/teste-api.service';
import { TesteApi } from './application/api/teste.api';
import { ARMAZEM_MENSAGENS } from './application/ports/armazem-mensagens.port';
import { TESTE_REPOSITORIO } from './application/ports/teste-repositorio.port';
import { ConsultaSnapshotTesteImpl } from './application/services/consulta-snapshot-teste';
import { EnviarMensagemTesteUseCase } from './application/use-cases/enviar-mensagem-teste.use-case';
import { ObterEstadoTesteBaseUseCase } from './application/use-cases/obter-estado-teste-base.use-case';
import { ObterEstadoTesteUseCase } from './application/use-cases/obter-estado-teste.use-case';
import { ReiniciarTesteUseCase } from './application/use-cases/reiniciar-teste.use-case';
import { TestarBaseUseCase } from './application/use-cases/testar-base.use-case';
import { MensagensTestePrismaRepository } from './infrastructure/repositories/mensagens-teste.prisma-repository';
import { TestePrismaRepository } from './infrastructure/repositories/teste.prisma-repository';
import { TesteBaseUppController } from './presentation/controllers/teste-base-upp.controller';
import { TesteBaseController } from './presentation/controllers/teste-base.controller';
import { TesteController } from './presentation/controllers/teste.controller';
import { TesteUppController } from './presentation/controllers/teste-upp.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [TesteController, TesteUppController, TesteBaseController, TesteBaseUppController],
  providers: [
    ObterEstadoTesteUseCase,
    EnviarMensagemTesteUseCase,
    ReiniciarTesteUseCase,
    ObterEstadoTesteBaseUseCase,
    TestarBaseUseCase,
    ConsultaSnapshotTesteImpl,
    TestePrismaRepository,
    { provide: TESTE_REPOSITORIO, useExisting: TestePrismaRepository },
    MensagensTestePrismaRepository,
    { provide: ARMAZEM_MENSAGENS, useExisting: MensagensTestePrismaRepository },
    TesteApiService,
    { provide: TesteApi, useExisting: TesteApiService },
  ],
  exports: [TesteApi],
})
export class TesteModule implements OnModuleInit {
  constructor(
    @Inject(AcoesApi) private readonly acoes: AcoesApi,
    private readonly consulta: ConsultaSnapshotTesteImpl,
  ) {}

  /** O gateway de ações valida o snapshot de teste contra `test_snapshots` da empresa. */
  onModuleInit(): void {
    this.acoes.registrarConsultaSnapshotTeste(this.consulta);
  }
}
