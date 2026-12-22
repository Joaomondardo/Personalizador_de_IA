import { Global, Module } from '@nestjs/common';
import { NUMEROS_REPOSITORIO } from './application/ports/numeros-repositorio.port';
import { ColetarNumerosUseCase } from './application/use-cases/coletar-numeros.use-case';
import { ColetaNumeros } from './infrastructure/jobs/coleta-numeros';
import { NumerosPrismaRepository } from './infrastructure/repositories/numeros.prisma-repository';

// Números do atendimento copiados do Uppchannel para os Gestores (PR D4). Só este módulo escreve nas tabelas `service_metrics_*`.
@Global()
@Module({
  providers: [{ provide: NUMEROS_REPOSITORIO, useClass: NumerosPrismaRepository }, ColetarNumerosUseCase, ColetaNumeros],
})
export class NumerosAtendimentoModule {}
