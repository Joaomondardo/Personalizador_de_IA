import { Controller, Get, Header, Param } from '@nestjs/common';
import { z } from 'zod';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { Ctx, Papeis, SomenteCliente } from '../../../../compartilhado/http/decorators';
import { PipeZod } from '../../../../compartilhado/http/pipe-zod';
import type { PainelCanal, RecursoCatalogo } from '../../domain/canal';
import { ListarCatalogoCanalUseCase } from '../../application/use-cases/listar-catalogo-canal.use-case';

const idSchema = z.string().uuid();
/** Id de painel do canal: vai ao caminho da API, então recusa o que mudaria o caminho (`.`, `..`, barras, espaços e controles). */
// eslint-disable-next-line no-control-regex
const painelIdSchema = z.string().min(1).max(200).refine((v) => v !== '.' && v !== '..' && !/[/\\\s\u0000-\u001f\u007f]/.test(v), 'id inválido');

/** Formato da resposta de `crm/panels/:id`: nomes em português para as telas. */
function paraResposta(p: PainelCanal) {
  return { id: p.id, nome: p.nome, etapas: p.etapas, motivosPerda: p.motivosPerda };
}

/** Equipes, atendentes e etiquetas do canal para a tela de configuração das ações. Só a conta gestora da própria empresa. Sem cache de navegador. */
@Controller('channel')
@SomenteCliente()
@Papeis('CLIENTE_GESTOR')
export class CatalogoCanalClienteController {
  constructor(private readonly catalogo: ListarCatalogoCanalUseCase) {}

  @Get('teams')
  @Header('Cache-Control', 'no-store')
  equipes(@Ctx() ctx: ContextoAcesso) {
    return this.catalogo.executar(ctx, 'equipes');
  }

  @Get('agents')
  @Header('Cache-Control', 'no-store')
  atendentes(@Ctx() ctx: ContextoAcesso) {
    return this.catalogo.executar(ctx, 'atendentes');
  }

  @Get('tags')
  @Header('Cache-Control', 'no-store')
  etiquetas(@Ctx() ctx: ContextoAcesso) {
    return this.catalogo.executar(ctx, 'etiquetas');
  }

  /** Painéis do CRM (`{ itens: [{ id, nome }] }`). Falha do canal: 503 `CRM_INDISPONIVEL`. */
  @Get('crm/panels')
  @Header('Cache-Control', 'no-store')
  paineis(@Ctx() ctx: ContextoAcesso) {
    return this.catalogo.executar(ctx, 'paineis');
  }

  /** Um painel com as etapas e os motivos de perda. */
  @Get('crm/panels/:painelId')
  @Header('Cache-Control', 'no-store')
  async painel(@Ctx() ctx: ContextoAcesso, @Param('painelId', new PipeZod(painelIdSchema)) painelId: string) {
    return paraResposta(await this.catalogo.obterPainel(ctx, painelId));
  }
}

/** A mesma leitura para a conta Upp, sobre a empresa escolhida na URL. */
@Controller('tenants/:id/channel')
@Papeis('MASTER', 'UPP')
export class CatalogoCanalUppController {
  constructor(private readonly catalogo: ListarCatalogoCanalUseCase) {}

  private ler(ctx: ContextoAcesso, tenantId: string, recurso: RecursoCatalogo) {
    return this.catalogo.executar(ctx.paraTenant(tenantId), recurso);
  }

  @Get('teams')
  @Header('Cache-Control', 'no-store')
  equipes(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) id: string) {
    return this.ler(ctx, id, 'equipes');
  }

  @Get('agents')
  @Header('Cache-Control', 'no-store')
  atendentes(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) id: string) {
    return this.ler(ctx, id, 'atendentes');
  }

  @Get('tags')
  @Header('Cache-Control', 'no-store')
  etiquetas(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) id: string) {
    return this.ler(ctx, id, 'etiquetas');
  }

  @Get('crm/panels')
  @Header('Cache-Control', 'no-store')
  paineis(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) id: string) {
    return this.ler(ctx, id, 'paineis');
  }

  @Get('crm/panels/:painelId')
  @Header('Cache-Control', 'no-store')
  async painel(@Ctx() ctx: ContextoAcesso, @Param('id', new PipeZod(idSchema)) id: string, @Param('painelId', new PipeZod(painelIdSchema)) painelId: string) {
    return paraResposta(await this.catalogo.obterPainel(ctx.paraTenant(id), painelId));
  }
}
