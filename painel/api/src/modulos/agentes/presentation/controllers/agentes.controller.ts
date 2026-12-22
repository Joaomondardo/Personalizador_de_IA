import { Body, Controller, Get, Header, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import { AlterarArquivamentoUseCase } from '../../application/use-cases/alterar-arquivamento.use-case';
import { AlterarConhecimentoUseCase } from '../../application/use-cases/alterar-conhecimento.use-case';
import { AlterarRascunhoUseCase } from '../../application/use-cases/alterar-rascunho.use-case';
import { ConsultarVersoesUseCase } from '../../application/use-cases/consultar-versoes.use-case';
import { ConsultarWebhookAgenteUseCase } from '../../application/use-cases/consultar-webhook-agente.use-case';
import { CriarAgenteUseCase } from '../../application/use-cases/criar-agente.use-case';
import { DuplicarAgenteUseCase } from '../../application/use-cases/duplicar-agente.use-case';
import { WebhooksAgenteUseCase } from '../../application/use-cases/webhooks-agente.use-case';
import { EstimarConsumoUseCase } from '../../application/use-cases/estimar-consumo.use-case';
import { ListarAgentesUseCase } from '../../application/use-cases/listar-agentes.use-case';
import { ObterAgenteUseCase } from '../../application/use-cases/obter-agente.use-case';
import { ObterValidacaoUseCase } from '../../application/use-cases/obter-validacao.use-case';
import { ObterAcessoUseCase } from '../../application/use-cases/obter-acesso.use-case';
import { PublicarAgenteUseCase } from '../../application/use-cases/publicar-agente.use-case';
import { RevisaoFinalUseCase } from '../../application/use-cases/revisao-final.use-case';
import { RestaurarVersaoUseCase } from '../../application/use-cases/restaurar-versao.use-case';
import { PipeComRevisao, PipeNumeroVersao, PipeUuid } from '../pipes';
import { gerarWebhookSchema } from './webhooks-agente.controller';
import {
  type AlterarRascunhoEntrada, alterarRascunhoSchema, type CompararEntrada, compararSchema,
  type ConhecimentoEntrada, conhecimentoSchema, type EstimarConsumoEntrada, estimarConsumoSchema, type ConsultaAgentesEntrada, consultaAgentesSchema, type CriarAgenteEntrada,
  criarAgenteSchema, type DuplicarAgenteEntrada, duplicarAgenteSchema, type PublicarEntrada, publicarSchema,
  type RestaurarVersaoEntrada, restaurarVersaoSchema,
} from '../schemas/agentes.schema';
import { serializarDetalheVersao, serializarRevisaoRascunho, serializarVersao } from '../schemas/serializadores';

const ESCRITA = ['CLIENTE_GESTOR'] as const;

/** Sem regra de negócio: valida a entrada, chama o caso de uso e serializa. Leitura para qualquer papel autenticado. */
@Controller('agents')
@SomenteCliente()
export class AgentesController {
  constructor(
    private readonly listarAgentes: ListarAgentesUseCase,
    private readonly obterAcesso: ObterAcessoUseCase,
    private readonly obterAgente: ObterAgenteUseCase,
    private readonly criarAgente: CriarAgenteUseCase,
    private readonly duplicarAgente: DuplicarAgenteUseCase,
    private readonly alterarRascunho: AlterarRascunhoUseCase,
    private readonly alterarConhecimento: AlterarConhecimentoUseCase,
    private readonly arquivamento: AlterarArquivamentoUseCase,
    private readonly validacao: ObterValidacaoUseCase,
    private readonly estimativa: EstimarConsumoUseCase,
    private readonly publicar: PublicarAgenteUseCase,
    private readonly versoes: ConsultarVersoesUseCase,
    private readonly restaurarVersao: RestaurarVersaoUseCase,
    private readonly webhook: ConsultarWebhookAgenteUseCase,
    private readonly webhooksAgente: WebhooksAgenteUseCase,
    private readonly revisaoFinal: RevisaoFinalUseCase,
  ) {}

  @Get()
  listar(@Ctx() ctx: ContextoAcesso, @Query(new PipeZod(consultaAgentesSchema)) q: ConsultaAgentesEntrada) {
    return this.listarAgentes.executar(ctx, { busca: q.busca || undefined, estado: q.estado ?? 'ATIVOS', pagina: q.pagina, porPagina: q.porPagina });
  }

  // Declarada antes de `:id` para não ser lida como um id.
  @Get('acesso')
  acesso(@Ctx() ctx: ContextoAcesso) {
    return this.obterAcesso.executar(ctx);
  }

  @Post()
  @Papeis(...ESCRITA)
  criar(@Ctx() ctx: ContextoAcesso, @Body(new PipeZod(criarAgenteSchema)) corpo: CriarAgenteEntrada) {
    return this.criarAgente.executar(ctx, corpo);
  }

  @Get(':id')
  obter(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.obterAgente.executar(ctx, id);
  }

  @Patch(':id/draft')
  @Papeis(...ESCRITA)
  alterar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(alterarRascunhoSchema)) corpo: AlterarRascunhoEntrada) {
    return this.alterarRascunho.executar(ctx, id, corpo);
  }

  @Put(':id/knowledge')
  @Papeis(...ESCRITA)
  conhecimento(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(conhecimentoSchema)) corpo: ConhecimentoEntrada) {
    return this.alterarConhecimento.executar(ctx, id, corpo);
  }

  @Post(':id/duplicate')
  @Papeis(...ESCRITA)
  duplicar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(duplicarAgenteSchema)) corpo: DuplicarAgenteEntrada) {
    return this.duplicarAgente.executar(ctx, id, corpo);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  arquivar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.arquivamento.arquivar(ctx, id);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  restaurar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.arquivamento.restaurar(ctx, id);
  }

  /** O gestor vê e copia o endereço (a única credencial do webhook): nunca em cache. Gerar e trocar valem para o gestor (abaixo); revogar segue só com a Upp. */
  @Get(':id/webhook')
  @Papeis(...ESCRITA)
  @Header('Cache-Control', 'no-store')
  webhookDoAgente(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.webhook.executar(ctx, id);
  }

  /** O gestor gera o webhook do próprio agente ou troca o caminho (o anterior deixa de valer). O caminho é a credencial: nunca em cache. */
  @Post(':id/webhook')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  @Throttle({ padrao: { limit: 20, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  gerarWebhook(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(gerarWebhookSchema)) corpo: z.infer<typeof gerarWebhookSchema>) {
    return this.webhooksAgente.gerarDaEmpresa(ctx, id, {
      ...(corpo.canalTipo ? { canalTipo: corpo.canalTipo } : {}),
      ...(corpo.cancelarFila !== undefined ? { cancelarFila: corpo.cancelarFila } : {}),
    });
  }

  /** Quanto ainda espera na fila do agente (para perguntar se cancela antes de trocar o endereço). */
  @Get(':id/webhook/fila')
  @Papeis(...ESCRITA)
  @Header('Cache-Control', 'no-store')
  filaDoWebhook(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.webhooksAgente.resumoDaFilaDaEmpresa(ctx, id);
  }

  @Get(':id/validation')
  validar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.validacao.executar(ctx, id);
  }

  /** Revisão final antes de publicar (DEV-366): o rascunho por etapa e o que muda desde a versão vigente. */
  @Get(':id/review')
  revisar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return this.revisaoFinal.executar(ctx, id);
  }

  /**
   * Estimativa de consumo por mensagem (tokenizador real, só na API: o prompt compilado leva as regras protegidas). POST porque leva o rascunho
   * não salvo; nada é gravado. Só números ao cliente. Leitura para qualquer papel da empresa.
   */
  @Post(':id/token-estimate')
  @HttpCode(200)
  @Throttle({ padrao: { limit: 60, ttl: 60_000 } })
  @Header('Cache-Control', 'no-store')
  estimarConsumo(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeZod(estimarConsumoSchema)) corpo: EstimarConsumoEntrada) {
    return this.estimativa.executar(ctx, id, corpo.rascunho ? { rascunho: corpo.rascunho } : {});
  }

  @Post(':id/publish')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  async publicarAgente(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Body(new PipeComRevisao(publicarSchema)) corpo: PublicarEntrada) {
    return this.publicar.executar(ctx, id, corpo);
  }

  @Get(':id/versions')
  async listarVersoes(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return (await this.versoes.listar(ctx, id)).map(serializarVersao);
  }

  // Declarada antes de `versions/:n`.
  @Get(':id/versions/compare')
  comparar(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Query(new PipeZod(compararSchema)) q: CompararEntrada) {
    return this.versoes.comparar(ctx, id, q.a, q.b);
  }

  @Get(':id/versions/:n')
  async versao(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string, @Param('n', PipeNumeroVersao) n: number) {
    return serializarDetalheVersao(await this.versoes.obter(ctx, id, n));
  }

  @Post(':id/versions/:n/restore')
  @HttpCode(200)
  @Papeis(...ESCRITA)
  restaurarDaVersao(
    @Ctx() ctx: ContextoAcesso,
    @Param('id', PipeUuid) id: string,
    @Param('n', PipeNumeroVersao) n: number,
    @Body(new PipeComRevisao(restaurarVersaoSchema)) corpo: RestaurarVersaoEntrada,
  ) {
    return this.restaurarVersao.executar(ctx, id, n, corpo);
  }

  @Get(':id/draft-revisions')
  async revisoes(@Ctx() ctx: ContextoAcesso, @Param('id', PipeUuid) id: string) {
    return (await this.versoes.revisoesDoRascunho(ctx, id)).map(serializarRevisaoRascunho);
  }
}
