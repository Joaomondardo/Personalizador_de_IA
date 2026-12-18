import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EntradaConsultaBase, SaidaConsultaBase } from '../../domain/consulta-base';
import type { EntradaExecucao, SaidaExecucao, SaudeMotor } from '../../domain/execucao';
import { MOTOR_PORT, type MotorPort } from '../ports/motor.port';
import { TOKEN_AUDIT_REPOSITORIO, type TokenAuditRepositorio } from '../ports/token-audit-repositorio.port';
import { ConsultarBaseUseCase } from '../use-cases/consultar-base.use-case';
import { ExecutarAgenteUseCase } from '../use-cases/executar-agente.use-case';
import type { ExecucaoApi } from './execucao.api';

@Injectable()
export class ExecucaoApiService implements ExecucaoApi {
  constructor(
    private readonly executarAgente: ExecutarAgenteUseCase,
    private readonly consultarBaseUseCase: ConsultarBaseUseCase,
    @Inject(TOKEN_AUDIT_REPOSITORIO) private readonly auditoria: TokenAuditRepositorio,
    @Inject(MOTOR_PORT) private readonly motor: MotorPort,
  ) {}

  executar(ctx: ContextoAcesso, entrada: EntradaExecucao): Promise<SaidaExecucao> {
    return this.executarAgente.executar(ctx, entrada);
  }

  consultarBase(ctx: ContextoAcesso, entrada: EntradaConsultaBase): Promise<SaidaConsultaBase> {
    return this.consultarBaseUseCase.executar(ctx, entrada);
  }

  contarConsultasDeBaseHoje(ctx: ContextoAcesso): Promise<number> {
    return this.auditoria.contarTesteDeBaseHoje(ctx, ctx.exigirTenant());
  }

  saudeMotor(): Promise<SaudeMotor> {
    return this.motor.saude();
  }
}
