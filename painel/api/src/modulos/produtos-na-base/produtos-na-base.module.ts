import { Module } from '@nestjs/common';
import { ConsultarProdutosNaBaseUseCase } from './application/use-cases/consultar-produtos-na-base.use-case';
import { CopiarProdutosUseCase } from './application/use-cases/copiar-produtos.use-case';
import { CortarProdutosUseCase } from './application/use-cases/cortar-produtos.use-case';
import { DescartarCopiaUseCase } from './application/use-cases/descartar-copia.use-case';
import { ReverterProdutosUseCase } from './application/use-cases/reverter-produtos.use-case';
import { ProdutosNaBaseController } from './presentation/controllers/produtos-na-base.controller';

/** Leva os produtos de cada empresa do cadastro para a base (DEV-363). Junta `empresas`, `conhecimento` e `agentes` pelas Apis; ninguém depende dele. */
@Module({
  controllers: [ProdutosNaBaseController],
  providers: [ConsultarProdutosNaBaseUseCase, CopiarProdutosUseCase, CortarProdutosUseCase, ReverterProdutosUseCase, DescartarCopiaUseCase],
})
export class ProdutosNaBaseModule {}
