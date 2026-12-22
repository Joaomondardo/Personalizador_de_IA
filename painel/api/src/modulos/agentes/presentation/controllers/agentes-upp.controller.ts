import { Body, Controller, Get, Header, HttpCode, Inject, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { AlterarArquivamentoUseCase } from '../../application/use-cases/alterar-arquivamento.use-case';
import { AlterarConhecimentoUseCase } from '../../application/use-cases/alterar-conhecimento.use-case';
import { AlterarRascunhoUseCase } from '../../application/use-cases/alterar-rascunho.use-case';
import { ConsultarVersoesUseCase } from '../../application/use-cases/consultar-versoes.use-case';
import { CriarAgenteUseCase } from '../../application/use-cases/criar-agente.use-case';
import { DuplicarAgenteUseCase } from '../../application/use-cases/duplicar-agente.use-case';
import { EstimarConsumoUseCase } from '../../application/use-cases/estimar-consumo.use-case';
import { ListarAgentesUseCase } from '../../application/use-cases/listar-agentes.use-case';
import { ObterAgenteUseCase } from '../../application/use-cases/obter-agente.use-case';
import { ObterValidacaoUseCase } from '../../application/use-cases/obter-validacao.use-case';
import { PublicarAgenteUseCase } from '../../application/use-cases/publicar-agente.use-case';
import { RestaurarVersaoUseCase } from '../../application/use-cases/restaurar-versao.use-case';
import { RevisaoFinalUseCase } from '../../application/use-cases/revisao-final.use-case';
import { PipeComRevisao, PipeNumeroVersao, PipeUuid } from '../pipes';
import {
  type AlterarRascunhoEntrada, alterarRascunhoSchema, type CompararEntrada, compararSchema, type ConhecimentoEntrada, conhecimentoSchema, type ConsultaAgentesEntrada, consultaAgentesSchema, type CriarAgenteEntrada, criarAgenteSchema,
  type DuplicarAgenteEntrada, duplicarAgenteSchema, type EstimarConsumoEntrada, estimarConsumoSchema,
  type PublicarEntrada, publicarSchema, type RestaurarVersaoEntrada, restaurarVersaoSchema,
} from '../schemas/agentes.schema';
import { serializarDetalheVersao, serializarRevisaoRascunho, serializarVersao } from '../schemas/serializadores';

const empresa = () => new PipeZod(z.string().uuid());

/**
 * A equipe Upp trabalha nos agentes de uma empresa (DEV-361): os mesmos casos de uso das rotas `/agents` do cliente, com o contexto fechado na
 * empresa da URL. Aqui toda gravação do rascunho exige `revisaoBase`, porque o cliente pode estar editando o mesmo agente. O webhook é de `webhooks-agente.controller.ts` (só MASTER) e não passa por aqui.
 */
@Controller('tenants/:id/agents')
@Papeis('MASTER', 'UPP')
export class AgentesUppController {
  constructor(
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    private readonly listarAgentes: ListarAgentesUseCase,
    private readonly obterAgente: ObterAgenteUseCase,
    private readonly criarAgente: CriarAgenteUseCase,
    private readonly duplicarAgente: DuplicarAgenteUseCase,
    private readonly arquivamento: AlterarArquivamentoUseCase,
    private readonly alterarRascunho: AlterarRascunhoUseCase,
    private readonly alterarConhecimento: AlterarConhecimentoUseCase,
    private readonly publicar: PublicarAgenteUseCase,
    private readonly restaurarVersao: RestaurarVersaoUseCase,
    private readonly validacao: ObterValidacaoUseCase,
    private readonly estimativa: EstimarConsumoUseCase,
    private readonly versoes: ConsultarVersoesUseCase,
    private readonly revisaoFinal: RevisaoFinalUseCase,
  ) {}

  @Get()
  async listar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Query(new PipeZod(consultaAgentesSchema)) q: ConsultaAgentesEntrada) {
    const daEmpresa = await this.empresas.contextoDaEmpresa(ctx, id);
    return this.listarAgentes.executar(daEmpresa, { busca: q.busca || undefined, estado: q.estado ?? 'ATIVOS', pagina: q.pagina, porPagina: q.porPagina });
  }

  @Post()
  async criar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Body(new PipeZod(criarAgenteSchema)) corpo: CriarAgenteEntrada) {
    return this.criarAgente.executar(await this.empresas.contextoDaEmpresa(ctx, id), corpo);
  }

  @Get(':agentId')
  async obter(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return this.obterAgente.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId);
  }

  @Patch(':agentId/draft')
  async alterar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Body(new PipeComRevisao(alterarRascunhoSchema)) corpo: AlterarRascunhoEntrada,
  ) {
    return this.alterarRascunho.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, corpo);
  }

  @Put(':agentId/knowledge')
  async vincularBases(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Body(new PipeComRevisao(conhecimentoSchema)) corpo: ConhecimentoEntrada,
  ) {
    return this.alterarConhecimento.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, corpo);
  }

  @Post(':agentId/publish')
  @HttpCode(200)
  async publicarAgente(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Body(new PipeComRevisao(publicarSchema)) corpo: PublicarEntrada,
  ) {
    return this.publicar.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, corpo);
  }

  /** Copia a versão para o rascunho; não publica. A Upp recupera a versão inteira, inclusive o que o cliente não vê. */
  @Post(':agentId/versions/:n/restore')
  @HttpCode(200)
  async restaurarDaVersao(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Param('n', PipeNumeroVersao) n: number,
    @Body(new PipeComRevisao(restaurarVersaoSchema)) corpo: RestaurarVersaoEntrada,
  ) {
    return this.restaurarVersao.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, n, corpo);
  }

  @Post(':agentId/duplicate')
  async duplicar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Body(new PipeZod(duplicarAgenteSchema)) corpo: DuplicarAgenteEntrada,
  ) {
    return this.duplicarAgente.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, corpo);
  }

  @Post(':agentId/archive')
  @HttpCode(200)
  async arquivar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return this.arquivamento.arquivar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId);
  }

  /** Reativar o agente arquivado (restaurar uma versão é outra rota). */
  @Post(':agentId/restore')
  @HttpCode(200)
  async reativar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return this.arquivamento.restaurar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId);
  }

  @Get(':agentId/validation')
  async validar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return this.validacao.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId);
  }

  /** O que a janela de publicar mostra: o rascunho por etapa e o que muda desde a versão no ar. */
  @Get(':agentId/review')
  async revisar(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return this.revisaoFinal.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId);
  }

  /** POST porque leva o rascunho não salvo; nada é gravado e o modelo não é chamado (igual à rota do cliente). */
  @Post(':agentId/token-estimate')
  @HttpCode(200)
  @Throttle({ padrao: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  async estimarConsumo(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Body(new PipeZod(estimarConsumoSchema)) corpo: EstimarConsumoEntrada,
  ) {
    return this.estimativa.executar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, corpo.rascunho ? { rascunho: corpo.rascunho } : {});
  }

  @Get(':agentId/versions')
  async listarVersoes(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return (await this.versoes.listar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId)).map(serializarVersao);
  }

  // Declarada antes de `versions/:n`.
  @Get(':agentId/versions/compare')
  async comparar(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', empresa()) id: string,
    @Param('agentId', PipeUuid) agenteId: string,
    @Query(new PipeZod(compararSchema)) q: CompararEntrada,
  ) {
    return this.versoes.comparar(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, q.a, q.b);
  }

  @Get(':agentId/versions/:n')
  async versao(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string, @Param('n', PipeNumeroVersao) n: number) {
    return serializarDetalheVersao(await this.versoes.obter(await this.empresas.contextoDaEmpresa(ctx, id), agenteId, n));
  }

  @Get(':agentId/draft-revisions')
  async revisoes(@Ctx() ctx: ContextoAcesso, @Param('id', empresa()) id: string, @Param('agentId', PipeUuid) agenteId: string) {
    return (await this.versoes.revisoesDoRascunho(await this.empresas.contextoDaEmpresa(ctx, id), agenteId)).map(serializarRevisaoRascunho);
  }
}
