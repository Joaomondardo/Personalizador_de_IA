import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { Canal, CanalFactory, CredenciaisCanal, EnvioMensagem, EquipeCanal, ItemCatalogo, PainelCanal, RecursoCatalogo, RegistroSimulado, TipoCanal } from '../../domain/canal';
import { CANAL_FACTORY } from '../ports/canal-factory.port';
import { LISTAR_EQUIPES, type ListarEquipes } from '../ports/listar-equipes.port';
import { LEITOR_ENVIOS_SIMULADOS, type LeitorEnviosSimulados } from '../ports/envio-simulado.port';
import { ConsultarTelefoneSessaoUseCase } from '../use-cases/consultar-telefone-sessao.use-case';
import { EnfileirarEnvioUseCase } from '../use-cases/enfileirar-envio.use-case';
import { ListarCatalogoCanalUseCase } from '../use-cases/listar-catalogo-canal.use-case';
import { ObterCredenciaisCanalUseCase } from '../use-cases/obter-credenciais-canal.use-case';
import type { CanaisApi } from './canais.api';

@Injectable()
export class CanaisApiService implements CanaisApi {
  constructor(
    @Inject(CANAL_FACTORY) private readonly fabrica: CanalFactory,
    private readonly enfileirar: EnfileirarEnvioUseCase,
    private readonly credenciais: ObterCredenciaisCanalUseCase,
    @Inject(LEITOR_ENVIOS_SIMULADOS) private readonly simulados: LeitorEnviosSimulados,
    @Inject(LISTAR_EQUIPES) private readonly equipes: ListarEquipes,
    private readonly catalogo: ListarCatalogoCanalUseCase,
    private readonly telefoneSessao: ConsultarTelefoneSessaoUseCase,
  ) {}

  consultarTelefoneDaSessao(ctx: ContextoAcesso, canalTipo: string, conversaId: string): Promise<string | null> {
    return this.telefoneSessao.executar(ctx, canalTipo, conversaId);
  }

  listarCatalogo(ctx: ContextoAcesso, recurso: RecursoCatalogo): Promise<{ itens: ItemCatalogo[] }> {
    return this.catalogo.executar(ctx, recurso);
  }

  obterPainelCrm(ctx: ContextoAcesso, painelId: string): Promise<PainelCanal> {
    return this.catalogo.obterPainel(ctx, painelId);
  }

  obterEquipe(ctx: ContextoAcesso, equipeId: string, t?: TransacaoCtx): Promise<EquipeCanal | null> {
    return this.equipes.obter(ctx, equipeId, t);
  }

  obter(tipo: TipoCanal): Canal {
    return this.fabrica.obter(tipo);
  }

  enfileirarEnvio(
    ctx: ContextoAcesso,
    tipo: TipoCanal,
    envio: EnvioMensagem,
    opcoes: { chaveIdempotencia: string; atrasoSegundos?: number },
    t?: TransacaoCtx,
  ): Promise<{ jobId: string; duplicado: boolean }> {
    return this.enfileirar.executar(ctx, tipo, envio, opcoes, t);
  }

  enfileirarSequencia(
    ctx: ContextoAcesso,
    tipo: TipoCanal,
    envio: { conversaId: string; partes: string[] },
    opcoes: { chaveIdempotencia: string; atrasoSegundos?: number; agenteId?: string },
    t?: TransacaoCtx,
  ): Promise<{ jobId: string; duplicado: boolean }> {
    return this.enfileirar.sequencia(ctx, tipo, envio, opcoes, t);
  }

  obterCredenciais(ctx: ContextoAcesso, tenantId: string, t?: TransacaoCtx): Promise<CredenciaisCanal> {
    return this.credenciais.executar(ctx, tenantId, t);
  }

  enviosSimulados(ctx: ContextoAcesso): RegistroSimulado[] {
    return this.simulados.listar(ctx.exigirTenant());
  }
}
