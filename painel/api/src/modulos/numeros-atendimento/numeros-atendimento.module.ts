import { Global, Module } from '@nestjs/common';
import { NumerosAtendimentoApi } from './application/api/numeros-atendimento.api';
import { LEITURA_NUMEROS_REPOSITORIO, type LeituraNumerosRepositorio } from './application/ports/leitura-numeros.port';
import { LerNumerosUseCase } from './application/use-cases/ler-numeros.use-case';
import { NumerosPrismaRepository } from './infrastructure/repositories/numeros.prisma-repository';

/** Números do atendimento copiados do Uppchannel (PR D4). Os outros módulos só leem, por `NumerosAtendimentoApi`. */
@Global()
@Module({
  providers: [
    { provide: LEITURA_NUMEROS_REPOSITORIO, useClass: NumerosPrismaRepository },
    { provide: NumerosAtendimentoApi, inject: [LEITURA_NUMEROS_REPOSITORIO], useFactory: (r: LeituraNumerosRepositorio) => new LerNumerosUseCase(r) },
  ],
  exports: [NumerosAtendimentoApi],
})
export class NumerosAtendimentoModule {}
