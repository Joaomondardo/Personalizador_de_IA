import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { AdicionarDocumentoUseCase } from '../../application/use-cases/adicionar-documento.use-case';
import { AdicionarFaqUseCase } from '../../application/use-cases/adicionar-faq.use-case';
import { AdicionarLinkUseCase } from '../../application/use-cases/adicionar-link.use-case';
import { AlterarArquivamentoBaseUseCase } from '../../application/use-cases/alterar-arquivamento-base.use-case';
import { ArquivarItemUseCase } from '../../application/use-cases/arquivar-item.use-case';
import { AtualizarBaseUseCase } from '../../application/use-cases/atualizar-base.use-case';
import { CriarBaseUseCase } from '../../application/use-cases/criar-base.use-case';
import { EditarItemUseCase } from '../../application/use-cases/editar-item.use-case';
import { EditarTextoCopiadoUseCase } from '../../application/use-cases/editar-texto-copiado.use-case';
import { ListarBasesUseCase } from '../../application/use-cases/listar-bases.use-case';
import { ListarRevisoesUseCase } from '../../application/use-cases/listar-revisoes.use-case';
import { ObterBaseUseCase } from '../../application/use-cases/obter-base.use-case';
import { ReprocessarItemUseCase } from '../../application/use-cases/reprocessar-item.use-case';
import { documentoDoPedido } from '../documento-do-pedido';
import { UploadDocumentoInterceptor } from '../interceptors/upload-documento.interceptor';
import { PipeEdicaoDeItem, PipeUuid } from '../pipes';
import {
  type AtualizarBaseEntrada, atualizarBaseSchema, type ConsultaBasesEntrada, consultaBasesSchema, type CriarBaseEntrada,
  criarBaseSchema, type FaqEntrada, faqSchema, type LinkEntrada, linkSchema, type TextoCopiadoEntrada,
} from '../schemas/conhecimento.schema';
import { serializarBase, serializarDetalhe, serializarItem, serializarRevisao } from '../schemas/serializadores';

const empresa = () => new PipeZod(z.string().uuid());

/**
 * A equipe Upp lê e preenche as bases de uma empresa (DEV-361): os mesmos casos de uso, corpos e respostas das rotas `/knowledge-bases` do cliente,
 * com o contexto fechado na empresa da URL. O cliente vê "Equipe Upp" como autor; o nome da pessoa fica só na auditoria.
 */
@Controller('tenants/:id/knowledge-bases')
@Papeis('MASTER', 'UPP')
export class ConhecimentoUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly listarBases: ListarBasesUseCase,
    private readonly obterBase: ObterBaseUseCase,
    private readonly criarBase: CriarBaseUseCase,
    private readonly atualizarBase: AtualizarBaseUseCase,
    private readonly arquivamento: AlterarArquivamentoBaseUseCase,
    private readonly adicionarDocumento: AdicionarDocumentoUseCase,
    private readonly adicionarLink: AdicionarLinkUseCase,
    private readonly adicionarFaq: AdicionarFaqUseCase,
    private readonly editarItem: EditarItemUseCase,
    private readonly textoCopiado: EditarTextoCopiadoUseCase,
    private readonly arquivarItem: ArquivarItemUseCase,
    private readonly reprocessarItem: ReprocessarItemUseCase,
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

  @Post()
  async criar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Body(new PipeZod(criarBaseSchema)) corpo: CriarBaseEntrada) {
    return serializarDetalhe(await this.criarBase.executar(await this.empresas.contextoDaEmpresa(ctx, id), corpo));
  }

  @Patch(':baseId')
  async atualizar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeUuid) baseId: string,
    @Body(new PipeZod(atualizarBaseSchema)) corpo: AtualizarBaseEntrada,
  ) {
    return serializarDetalhe(await this.atualizarBase.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, corpo));
  }

  @Post(':baseId/archive')
  @HttpCode(200)
  async arquivar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeUuid) baseId: string) {
    return serializarDetalhe(await this.arquivamento.arquivar(await this.empresas.contextoDaEmpresa(ctx, id), baseId));
  }

  @Post(':baseId/restore')
  @HttpCode(200)
  async restaurar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeUuid) baseId: string) {
    return serializarDetalhe(await this.arquivamento.restaurar(await this.empresas.contextoDaEmpresa(ctx, id), baseId));
  }

  @Post(':baseId/items/document')
  @HttpCode(202)
  @UseInterceptors(UploadDocumentoInterceptor)
  async documento(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('baseId', PipeUuid) baseId: string, @Req() req: Request) {
    const r = await this.adicionarDocumento.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, documentoDoPedido(req));
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Post(':baseId/items/link')
  @HttpCode(202)
  async link(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeUuid) baseId: string,
    @Body(new PipeZod(linkSchema)) corpo: LinkEntrada,
  ) {
    const r = await this.adicionarLink.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, corpo);
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Post(':baseId/items/faq')
  @HttpCode(202)
  async faq(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeUuid) baseId: string,
    @Body(new PipeZod(faqSchema)) corpo: FaqEntrada,
  ) {
    const r = await this.adicionarFaq.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, corpo);
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Put(':baseId/items/:itemId')
  @HttpCode(202)
  async editar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeUuid) baseId: string,
    @Param('itemId', PipeUuid) itemId: string,
    @Body(new PipeEdicaoDeItem()) corpo: FaqEntrada | TextoCopiadoEntrada,
  ) {
    const daEmpresa = await this.empresas.contextoDaEmpresa(ctx, id);
    const r = 'texto' in corpo ? await this.textoCopiado.executar(daEmpresa, baseId, itemId, corpo.texto) : await this.editarItem.executar(daEmpresa, baseId, itemId, corpo);
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Post(':baseId/items/:itemId/archive')
  @HttpCode(200)
  async arquivarDoItem(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeUuid) baseId: string,
    @Param('itemId', PipeUuid) itemId: string,
  ) {
    return this.arquivarItem.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, itemId);
  }

  @Post(':baseId/items/:itemId/retry')
  @HttpCode(202)
  async reprocessar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('baseId', PipeUuid) baseId: string,
    @Param('itemId', PipeUuid) itemId: string,
  ) {
    return { item: serializarItem(await this.reprocessarItem.executar(await this.empresas.contextoDaEmpresa(ctx, id), baseId, itemId)) };
  }
}
