import {
  Body, Controller, Get, HttpCode, Param, type PipeTransform, Post, Patch, Put, Query, Req, UseInterceptors,
} from '@nestjs/common';
import type { Request } from 'express';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao, ErroNaoEncontrado } from '../../../../compartilhado/domain/erros';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AdicionarDocumentoUseCase } from '../../application/use-cases/adicionar-documento.use-case';
import { AdicionarFaqUseCase } from '../../application/use-cases/adicionar-faq.use-case';
import { AdicionarLinkUseCase } from '../../application/use-cases/adicionar-link.use-case';
import { AlterarArquivamentoBaseUseCase } from '../../application/use-cases/alterar-arquivamento-base.use-case';
import { ArquivarItemUseCase } from '../../application/use-cases/arquivar-item.use-case';
import { AtualizarBaseUseCase } from '../../application/use-cases/atualizar-base.use-case';
import { CriarBaseUseCase } from '../../application/use-cases/criar-base.use-case';
import { EditarItemUseCase } from '../../application/use-cases/editar-item.use-case';
import { ConsultarUsoVisaoUseCase } from '../../application/use-cases/consultar-uso-visao.use-case';
import { ListarBasesUseCase } from '../../application/use-cases/listar-bases.use-case';
import { ListarRevisoesUseCase } from '../../application/use-cases/listar-revisoes.use-case';
import { ObterBaseUseCase } from '../../application/use-cases/obter-base.use-case';
import { ReprocessarItemUseCase } from '../../application/use-cases/reprocessar-item.use-case';
import { UploadDocumentoInterceptor } from '../interceptors/upload-documento.interceptor';
import {
  type AtualizarBaseEntrada, atualizarBaseSchema, type ConsultaUsoVisaoEntrada, consultaUsoVisaoSchema, type ConsultaBasesEntrada, consultaBasesSchema, type CriarBaseEntrada,
  criarBaseSchema, type FaqEntrada, faqSchema, type LinkEntrada, linkSchema,
} from '../schemas/conhecimento.schema';
import { serializarBase, serializarDetalhe, serializarItem, serializarRevisao } from '../schemas/serializadores';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id malformado é tratado como "não encontrado": não vaza nada e não chega ao banco. */
class PipeUuid implements PipeTransform<string, string> {
  transform(valor: string): string {
    if (!UUID.test(valor)) throw new ErroNaoEncontrado('Não encontramos o que você procura.');
    return valor.toLowerCase();
  }
}

const ESCRITA = ['CLIENTE_GESTOR'] as const;

/** Sem regra de negócio: valida a entrada, chama o caso de uso e serializa. Leitura para qualquer papel autenticado. */
@Controller('knowledge-bases')
@SomenteCliente()
export class ConhecimentoController {
  constructor(
    private readonly listarBases: ListarBasesUseCase,
    private readonly obterBase: ObterBaseUseCase,
    private readonly criarBase: CriarBaseUseCase,
    private readonly atualizarBase: AtualizarBaseUseCase,
    private readonly arquivamento: AlterarArquivamentoBaseUseCase,
    private readonly adicionarDocumento: AdicionarDocumentoUseCase,
    private readonly adicionarLink: AdicionarLinkUseCase,
    private readonly adicionarFaq: AdicionarFaqUseCase,
    private readonly editarItem: EditarItemUseCase,
    private readonly arquivarItem: ArquivarItemUseCase,
    private readonly reprocessarItem: ReprocessarItemUseCase,
    private readonly listarRevisoes: ListarRevisoesUseCase,
    private readonly usoVisao: ConsultarUsoVisaoUseCase,
  ) {}

  @Get()
  async listar(@Ctx() ctx: ContextoAcesso, @Query(new PipeZod(consultaBasesSchema)) q: ConsultaBasesEntrada) {
    const bases = await this.listarBases.executar(ctx, {
      busca: q.busca,
      tipo: q.tipo && q.tipo !== 'TODOS' ? q.tipo : undefined,
      arquivadas: q.arquivadas,
    });
    return bases.map(serializarBase);
  }

  @Post()
  @Papeis(...ESCRITA)
  async criar(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(criarBaseSchema)) corpo: CriarBaseEntrada) {
    return serializarDetalhe(await this.criarBase.executar(ctx, corpo));
  }

  /** Consumo da leitura de imagens por IA da empresa. Antes de `:id` para não ser lida como um id. */
  @Get('vision-usage')
  @Papeis(...ESCRITA)
  consumoVisao(@Ctx() ctx: ContextoAcesso, @Query(new PipeZod(consultaUsoVisaoSchema)) q: ConsultaUsoVisaoEntrada) {
    return this.usoVisao.executar(ctx, q);
  }

  @Get(':id')
  async obter(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return serializarDetalhe(await this.obterBase.executar(ctx, id));
  }

  @Patch(':id')
  @Papeis(...ESCRITA)
  async atualizar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(atualizarBaseSchema)) corpo: AtualizarBaseEntrada) {
    return serializarDetalhe(await this.atualizarBase.executar(ctx, id, corpo));
  }

  @Post(':id/archive')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  async arquivar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return serializarDetalhe(await this.arquivamento.arquivar(ctx, id));
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  async restaurar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return serializarDetalhe(await this.arquivamento.restaurar(ctx, id));
  }

  @Get(':id/revisions')
  async revisoes(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return (await this.listarRevisoes.executar(ctx, id)).map(serializarRevisao);
  }

  @Post(':id/items/document')
  @HttpCode(202)
  @Papeis(...ESCRITA)
  @UseInterceptors(UploadDocumentoInterceptor)
  async documento(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Req() req: Request) {
    const arquivo = req.file;
    if (!arquivo) throw new ErroValidacao('Envie um arquivo.', [{ campo: 'arquivo', mensagem: 'Campo obrigatório.' }]);
    const r = await this.adicionarDocumento.executar(ctx, id, { nomeOriginal: arquivo.originalname, conteudo: arquivo.buffer });
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Post(':id/items/link')
  @HttpCode(202)
  @Papeis(...ESCRITA)
  async link(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(linkSchema)) corpo: LinkEntrada) {
    const r = await this.adicionarLink.executar(ctx, id, corpo);
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Post(':id/items/faq')
  @HttpCode(202)
  @Papeis(...ESCRITA)
  async faq(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(faqSchema)) corpo: FaqEntrada) {
    const r = await this.adicionarFaq.executar(ctx, id, corpo);
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Put(':id/items/:itemId')
  @HttpCode(202)
  @Papeis(...ESCRITA)
  async editar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', PipeUuid) id: string,
    @Param('itemId', PipeUuid) itemId: string,
    @Body(new PipeZod(faqSchema)) corpo: FaqEntrada,
  ) {
    const r = await this.editarItem.executar(ctx, id, itemId, corpo);
    return { item: serializarItem(r.item), revisao: r.revisao };
  }

  @Post(':id/items/:itemId/archive')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  arquivarDoItem(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Param('itemId', PipeUuid) itemId: string) {
    return this.arquivarItem.executar(ctx, id, itemId);
  }

  @Post(':id/items/:itemId/retry')
  @HttpCode(202)
  @Papeis(...ESCRITA)
  async reprocessar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Param('itemId', PipeUuid) itemId: string) {
    return { item: serializarItem(await this.reprocessarItem.executar(ctx, id, itemId)) };
  }
}
