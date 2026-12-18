import { Global, Module } from '@nestjs/common';
import { RETENCAO_REPOSITORIO } from './application/ports/retencao-repositorio.port';
import { ExpurgarVencidosUseCase } from './application/use-cases/expurgar-vencidos.use-case';
import { ExpurgoRetencao } from './infrastructure/jobs/expurgo-retencao';
import { RetencaoPrismaRepository } from './infrastructure/repositories/retencao.prisma-repository';

// Expurgo por prazo (P8). @Global como os demais, mas sem Api pública: ninguém chama este módulo, ele só roda o job.
@Global()
@Module({
  providers: [
    { provide: RETENCAO_REPOSITORIO, useClass: RetencaoPrismaRepository },
    ExpurgarVencidosUseCase,
    ExpurgoRetencao,
  ],
})
export class RetencaoModule {}
