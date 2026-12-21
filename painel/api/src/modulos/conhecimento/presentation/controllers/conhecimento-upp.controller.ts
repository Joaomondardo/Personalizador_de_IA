import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { ListarBasesUseCase } from '../../application/use-cases/listar-bases.use-case';
import { ListarRevisoesUseCase } from '../../application/use-cases/listar-revisoes.use-case';
import { ObterBaseUseCase } from '../../application/use-cases/obter-base.use-case';
import { PipeUuid } from '../pipes';
import { type ConsultaBasesEntrada, consultaBasesSchema } from '../schemas/conhecimento.schema';
import { serializarBase, serializarDetalhe, serializarRevisao } from '../schemas/serializadores';

const empresa = () => new PipeZod(z.string().uuid());

/**
 * A equipe Upp lê as bases de uma empresa, com os itens e as revisões (DEV-361): os mesmos casos de uso das rotas `/knowledge-bases` do cliente,
 * com o contexto fechado na empresa da URL. Só leitura.
 */
@Controller('tenants/:id/knowledge-bases')
@Papeis('MASTER', 'UPP')
export class ConhecimentoUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly listarBases: ListarBasesUseCase,
    private readonly obterBase: ObterBaseUseCase,
    private readonly listarRevisoes: ListarRevisoesUseCase,
  ) {}

  @Get()
  async listar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Query(new PipeZod(consultaBasesSchema)) q: ConsultaBasesEntrada) {
    const bases = await this.listarBases.executar(await this.empresas.contextoDaEmpresa(ctx, id), {
      busca: q.busca,
      tipo: q.tipo && q.tipo !== 'TODOS' ? q.tipo : undefined,
      arquivadas: q.arquivadas,
    });
    return bases.map(serializarBase);
  }

  @Get(':baseId')
  async obter(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeUuid) baseId: string) {
    return serializarDetalhe(await this.obterBase.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId));
  }

  @Get(':baseId/revisions')
  async revisoes(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeUuid) baseId: string) {
    return (await this.listarRevisoes.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId)).map(serializarRevisao);
  }
}
