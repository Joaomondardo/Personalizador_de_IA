import { Global, Module } from '@nestjs/common';
import { TravaExclusiva } from '../../compartilhado/domain/trava-exclusiva';
import { AtendimentosCanalApi } from '../canais/application/api/atendimentos-canal.api';
import { EmpresasApi } from '../empresas/application/api/empresas.api';
import { NumerosAtendimentoApi } from './application/api/numeros-atendimento.api';
import { ColetarNumerosUseCase } from './application/use-cases/coletar-numeros.use-case';
import { LerNumerosUseCase } from './application/use-cases/ler-numeros.use-case';
import { ColetaNumeros } from './infrastructure/jobs/coleta-numeros';
import { NumerosPrismaRepository } from './infrastructure/repositories/numeros.prisma-repository';

/** Números do atendimento copiados do Uppchannel (PR D4). Os outros módulos só leem, por `NumerosAtendimentoApi`. */
@Global()
@Module({
  providers: [
    NumerosPrismaRepository,
    { provide: NumerosAtendimentoApi, inject: [NumerosPrismaRepository], useFactory: (r: NumerosPrismaRepository) => new LerNumerosUseCase(r) },
    {
      provide: ColetarNumerosUseCase,
      inject: [NumerosPrismaRepository, AtendimentosCanalApi, EmpresasApi, TravaExclusiva],
      useFactory: (r: NumerosPrismaRepository, a: AtendimentosCanalApi, e: EmpresasApi, t: TravaExclusiva) => new ColetarNumerosUseCase(r, a, e, t),
    },
    ColetaNumeros,
  ],
  exports: [NumerosAtendimentoApi],
})
export class NumerosAtendimentoModule {}
