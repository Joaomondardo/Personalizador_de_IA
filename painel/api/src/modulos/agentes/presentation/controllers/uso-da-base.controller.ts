import { Controller, Get, Inject, Param, type PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ConsultarUsoDaBaseUseCase } from '../../application/use-cases/consultar-uso-da-base.use-case';
import { ContarAgentesPorBaseUseCase } from '../../application/use-cases/contar-agentes-por-base.use-case';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id malformado é "não encontrado", com o mesmo erro da base que não existe. */
class PipeUuidDaBase implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos esta base de conhecimento.', 'BASE_NAO_ENCONTRADA');
    return valor.toLowerCase();
  }
}

/** Fica em `agentes`, que já depende de `conhecimento`: o contrário seria ciclo. Leitura para gestor e leitor. */
@Controller('knowledge-bases')
@SomenteCliente()
export class UsoDaBaseController {
  constructor(
    private readonly uso: ConsultarUsoDaBaseUseCase,
    private readonly contagem: ContarAgentesPorBaseUseCase,
  ) {}

  /** Dois trechos de propósito: `/knowledge-bases/uso` cairia em `/knowledge-bases/:id`, do módulo `conhecimento`. */
  @Get('uso/agentes')
  contar(@Ctx() ctx: ContextoAcesso) {
    return this.contagem.executar(ctx);
  }

  @Get(':id/uso')
  consultar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuidDaBase) id: string) {
    return this.uso.executar(ctx, id);
  }
}

const empresa = () => new PipeZod(z.string().uuid());

/** O mesmo 404 das rotas vizinhas `/tenants/:id/knowledge-bases/:baseId`, que são do módulo `conhecimento`. */
class PipeUuidDaBaseUpp implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos o que você procura.');
    return valor.toLowerCase();
  }
}

/** As mesmas leituras para a equipe Upp, com o contexto fechado na empresa da URL (DEV-363, E3.2). */
@Controller('tenants/:id/knowledge-bases')
@Papeis('MASTER', 'UPP')
export class UsoDaBaseUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly uso: ConsultarUsoDaBaseUseCase,
    private readonly contagem: ContarAgentesPorBaseUseCase,
  ) {}

  @Get('uso/agentes')
  async contar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string) {
    return this.contagem.executar(await this.empresas.contextoDaEmpresa(ctx, id));
  }

  @Get(':baseId/uso')
  async consultar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeUuidDaBaseUpp) baseId: string) {
    return this.uso.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId);
  }
}
