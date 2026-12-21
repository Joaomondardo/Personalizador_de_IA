import { Global, Module } from '@nestjs/common';
import { EmpresasApiService } from './application/api/empresas-api.service';
import { ProdutosNaBaseApiService } from './application/api/produtos-na-base-api.service';
import { ProdutosNaBaseApi } from './application/api/produtos-na-base.api';
import { EmpresasApi } from './application/api/empresas.api';
import { AlterarAcessoUseCase } from './application/use-cases/alterar-acesso.use-case';
import { AlterarLimiteVisaoUseCase } from './application/use-cases/alterar-limite-visao.use-case';
import { AlterarDadosEmpresaUseCase } from './application/use-cases/alterar-dados-empresa.use-case';
import { DadosEmpresaUseCase } from './application/use-cases/dados-empresa.use-case';
import { CriarEmpresaUseCase } from './application/use-cases/criar-empresa.use-case';
import { IntegracaoContaUseCase } from './application/use-cases/integracao-conta.use-case';
import { ListarEmpresasUseCase } from './application/use-cases/listar-empresas.use-case';
import { ObterEmpresaUseCase } from './application/use-cases/obter-empresa.use-case';
import { DADOS_EMPRESA_REPOSITORIO } from './domain/repositories/dados-empresa-repositorio';
import { EMPRESA_REPOSITORIO } from './domain/repositories/empresa-repositorio';
import { PRODUTOS_NA_BASE_REPOSITORIO } from './domain/repositories/produtos-na-base-repositorio';
import { DadosEmpresaPrismaRepository } from './infrastructure/repositories/dados-empresa.prisma-repository';
import { EmpresaPrismaRepository } from './infrastructure/repositories/empresa.prisma-repository';
import { ProdutosNaBasePrismaRepository } from './infrastructure/repositories/produtos-na-base.prisma-repository';
import { EmpresasController } from './presentation/controllers/empresas.controller';
import { TenantIntegracaoController } from './presentation/controllers/tenant-integracao.controller';

// Módulo @Global: os outros módulos injetam só o token da Api, sem importar este módulo.
@Global()
@Module({
  controllers: [EmpresasController, TenantIntegracaoController],
  providers: [
    ListarEmpresasUseCase,
    ObterEmpresaUseCase,
    CriarEmpresaUseCase,
    AlterarAcessoUseCase,
    AlterarLimiteVisaoUseCase,
    AlterarDadosEmpresaUseCase,
    DadosEmpresaUseCase,
    IntegracaoContaUseCase,
    EmpresasApiService,
    EmpresaPrismaRepository,
    { provide: EMPRESA_REPOSITORIO, useExisting: EmpresaPrismaRepository },
    DadosEmpresaPrismaRepository,
    { provide: DADOS_EMPRESA_REPOSITORIO, useExisting: DadosEmpresaPrismaRepository },
    ProdutosNaBasePrismaRepository,
    { provide: PRODUTOS_NA_BASE_REPOSITORIO, useExisting: ProdutosNaBasePrismaRepository },
    ProdutosNaBaseApiService,
    { provide: ProdutosNaBaseApi, useExisting: ProdutosNaBaseApiService },
    { provide: EmpresasApi, useExisting: EmpresasApiService },
  ],
  exports: [EmpresasApi, ProdutosNaBaseApi],
})
export class EmpresasModule {}
