import { Inject, Injectable, Logger } from '@nestjs/common';
import { CANAL_UPPCHANNEL_GRAVADO } from '../../../../compartilhado/domain/canal-gravado';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import type { ItemCatalogo, PainelCanal, RecursoCatalogo, TipoCanal } from '../../domain/canal';
import { CANAL_FACTORY } from '../ports/canal-factory.port';
import type { CanalFactory } from '../../domain/canal';
import { ObterCredenciaisCanalUseCase } from './obter-credenciais-canal.use-case';

/** Validade da lista em memória, por empresa e recurso: telas de configuração não precisam do dado em tempo real. */
export const VALIDADE_CATALOGO_MS = 60_000;

const CODIGOS: Record<RecursoCatalogo, string> = {
  equipes: 'EQUIPES_INDISPONIVEIS',
  atendentes: 'ATENDENTES_INDISPONIVEIS',
  etiquetas: 'ETIQUETAS_INDISPONIVEIS',
  paineis: 'CRM_INDISPONIVEL',
};
/** Código do detalhe de um painel de CRM (o mesmo da lista: a tela só precisa saber que o CRM não respondeu). */
const CODIGO_CRM = 'CRM_INDISPONIVEL';
const MENSAGENS: Record<RecursoCatalogo, string> = {
  equipes: 'A lista de equipes não está disponível no momento. Tente novamente mais tarde.',
  atendentes: 'A lista de atendentes não está disponível no momento. Tente novamente mais tarde.',
  etiquetas: 'A lista de etiquetas não está disponível no momento. Tente novamente mais tarde.',
  paineis: 'Os painéis do CRM não estão disponíveis no momento. Tente novamente mais tarde.',
};
const MENSAGEM_PAINEL = 'Não foi possível ler o painel do CRM no momento. Tente novamente mais tarde.';

/**
 * Listas do canal para as telas de configuração das ações (equipes, atendentes e etiquetas): usa o token da empresa da sessão (ou da
 * empresa escolhida pela conta Upp), cache de 60 s por empresa e recurso. Falha do canal vira 503 claro; nunca erro interno e nunca o token.
 * Também serve o chat de teste (só leitura): nunca há lista fictícia de reserva. Só na demonstração (máquina local) o canal é o simulado.
 */
@Injectable()
export class ListarCatalogoCanalUseCase {
  private readonly logger = new Logger('CatalogoCanal');
  private readonly cache = new Map<string, { ate: number; itens: ItemCatalogo[] }>();
  private readonly cachePaineis = new Map<string, { ate: number; painel: PainelCanal }>();

  constructor(
    @Inject(CANAL_FACTORY) private readonly fabrica: CanalFactory,
    private readonly credenciais: ObterCredenciaisCanalUseCase,
  ) {}

  async executar(ctx: ContextoAcesso, recurso: RecursoCatalogo, agora: number = Date.now()): Promise<{ itens: ItemCatalogo[] }> {
    const tenantId = ctx.exigirTenant();
    const chave = `${tenantId}:${recurso}`;
    const guardado = this.cache.get(chave);
    if (guardado && guardado.ate > agora) return { itens: guardado.itens };

    const canal = this.fabrica.obter(CANAL_UPPCHANNEL_GRAVADO as TipoCanal);
    let itens: ItemCatalogo[];
    try {
      const cred = await this.credenciais.executar(ctx, tenantId);
      if (canal.tipo !== 'simulado' && !cred.uppchannelToken) throw this.indisponivel(recurso);
      const r = await canal.catalogo.listar(cred, recurso);
      if (!r.sucesso) throw this.indisponivel(recurso);
      itens = r.itens;
    } catch (erro) {
      if (erro instanceof ErroAplicacao) throw erro;
      this.logger.warn(`Não foi possível ler ${recurso} do canal (${erro instanceof Error ? erro.name : 'erro'}).`);
      throw this.indisponivel(recurso);
    }
    this.cache.set(chave, { ate: agora + VALIDADE_CATALOGO_MS, itens });
    // Sem crescer para sempre: descarta o que já venceu quando o mapa passa de 500 entradas.
    if (this.cache.size > 500) for (const [k, v] of this.cache) if (v.ate <= agora) this.cache.delete(k);
    return { itens };
  }

  /**
   * Um painel de CRM com as etapas e os motivos de perda, para a tela de configuração de "Registrar no CRM". Mesmas regras da lista: token da
   * empresa, cache de 60 s por empresa e painel, falha vira 503 `CRM_INDISPONIVEL`. `painelId` já chega validado como id seguro de caminho.
   */
  async obterPainel(ctx: ContextoAcesso, painelId: string, agora: number = Date.now()): Promise<PainelCanal> {
    const tenantId = ctx.exigirTenant();
    const chave = `${tenantId}:painel:${painelId}`;
    const guardado = this.cachePaineis.get(chave);
    if (guardado && guardado.ate > agora) return guardado.painel;

    const canal = this.fabrica.obter(CANAL_UPPCHANNEL_GRAVADO as TipoCanal);
    let painel: PainelCanal;
    try {
      const cred = await this.credenciais.executar(ctx, tenantId);
      if (canal.tipo !== 'simulado' && !cred.uppchannelToken) throw new ErroAplicacao(CODIGO_CRM, MENSAGEM_PAINEL, 503);
      const r = await canal.catalogo.obterPainel(cred, painelId);
      if (!r.sucesso || !r.painel) {
        // Diagnóstico da pendência 4.12: só etapa, categoria, status e tempo (nunca o id do painel, a empresa, o token ou o corpo).
        if (r.falha) {
          const f = r.falha;
          this.logger.warn(`Painel do CRM indisponível: etapa=${f.etapa} categoria=${f.categoria} status=${f.status ?? 'sem_resposta'} duracaoMs=${f.duracaoMs}.`);
        }
        throw new ErroAplicacao(CODIGO_CRM, MENSAGEM_PAINEL, 503);
      }
      painel = r.painel;
    } catch (erro) {
      if (erro instanceof ErroAplicacao) throw erro;
      this.logger.warn(`Não foi possível ler o painel do CRM no canal (${erro instanceof Error ? erro.name : 'erro'}).`);
      throw new ErroAplicacao(CODIGO_CRM, MENSAGEM_PAINEL, 503);
    }
    this.cachePaineis.set(chave, { ate: agora + VALIDADE_CATALOGO_MS, painel });
    if (this.cachePaineis.size > 500) for (const [k, v] of this.cachePaineis) if (v.ate <= agora) this.cachePaineis.delete(k);
    return painel;
  }

  private indisponivel(recurso: RecursoCatalogo): ErroAplicacao {
    return new ErroAplicacao(CODIGOS[recurso], MENSAGENS[recurso], 503);
  }
}
