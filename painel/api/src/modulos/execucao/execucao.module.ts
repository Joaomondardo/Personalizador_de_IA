import { Global, Module } from '@nestjs/common';
import { AMBIENTE, type Ambiente } from '../../compartilhado/infrastructure/ambiente';
import { ExecucaoApiService } from './application/api/execucao-api.service';
import { ExecucaoApi } from './application/api/execucao.api';
import { MOTOR_PORT } from './application/ports/motor.port';
import { TOKEN_AUDIT_REPOSITORIO } from './application/ports/token-audit-repositorio.port';
import { ConsultarBaseUseCase } from './application/use-cases/consultar-base.use-case';
import { ExecutarAgenteUseCase } from './application/use-cases/executar-agente.use-case';
import { MotorHttpAdapter } from './infrastructure/adapters/motor-http.adapter';
import { MotorSaudeController } from './presentation/controllers/motor-saude.controller';
import { TokenAuditPrismaRepository } from './infrastructure/repositories/token-audit.prisma-repository';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [MotorSaudeController],
  providers: [
    ExecutarAgenteUseCase,
    ConsultarBaseUseCase,
    TokenAuditPrismaRepository,
    { provide: TOKEN_AUDIT_REPOSITORIO, useExisting: TokenAuditPrismaRepository },
    {
      provide: MOTOR_PORT,
      inject: [AMBIENTE],
      useFactory: (ambiente: Ambiente) => new MotorHttpAdapter({ url: ambiente.MOTOR_URL, token: ambiente.MOTOR_TOKEN_SERVICO }),
    },
    ExecucaoApiService,
    { provide: ExecucaoApi, useExisting: ExecucaoApiService },
  ],
  exports: [ExecucaoApi],
})
export class ExecucaoModule {}
