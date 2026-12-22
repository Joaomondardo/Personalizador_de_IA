import { Inject, Injectable, Logger } from '@nestjs/common';
import { CANAL_UPPCHANNEL } from '../../../../compartilhado/domain/canal-uppchannel';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao, ErroConflito, ErroProibido } from '../../../../compartilhado/domain/erros';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import type { CanalFactory, CredenciaisCanal, ResultadoLigacao } from '../../domain/canal';
import { CANAL_FACTORY } from '../ports/canal-factory.port';
import { ObterCredenciaisCanalUseCase } from './obter-credenciais-canal.use-case';

/** Teto do teste inteiro (espera do limite de taxa e chamada): a pessoa está olhando para o botão. */
export const TEMPO_LIMITE_TESTE_LIGACAO_MS = 10_000;
export const LIMITE_TESTES_POR_MINUTO = 5;
const JANELA_MS = 60_000;

const MENSAGENS: Record<ResultadoLigacao, string> = {
  FUNCIONOU: 'A ligação funcionou.',
  RECUSADA: 'O Uppchannel recusou a chave de acesso. Gere outra e guarde aqui.',
  INDISPONIVEL: 'Não foi possível falar com o Uppchannel agora. Tente de novo em instantes.',
};

/**
 * "Testar ligação" da tela Integração: uma leitura no Uppchannel com a chave guardada da empresa da sessão. Não usa `EQUIPES_FONTE`: vale mesmo
 * com as equipes locais. Em demonstração, a fábrica entrega o canal simulado e nada sai da máquina. Devolve, registra em log e audita só o
 * resultado: nunca a chave, nomes de equipes ou o corpo da resposta.
 */
@Injectable()
export class TestarLigacaoUseCase {
  private readonly logger = new Logger('Canais');
  /** Horários dos testes por empresa, na última janela. Vale por processo, como os demais limites em memória (docs/architecture.md). */
  private readonly testes = new Map<string, number[]>();

  constructor(
    @Inject(CANAL_FACTORY) private readonly fabrica: CanalFactory,
    private readonly credenciais: ObterCredenciaisCanalUseCase,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx: ContextoAcesso, opcoes: { agora?: number; tempoLimiteMs?: number } = {}): Promise<{ resultado: ResultadoLigacao; mensagem: string }> {
    if (ctx.ehUpp || ctx.papel !== 'CLIENTE_GESTOR') throw new ErroProibido();
    const tenantId = ctx.exigirTenant();
    let cred: CredenciaisCanal | null = null;
    try {
      cred = await this.credenciais.executar(ctx, tenantId);
    } catch (erro) {
      this.avisar('a chave guardada não pôde ser lida', erro);
    }
    if (cred && !cred.uppchannelToken) throw new ErroConflito('Guarde a chave de acesso do Uppchannel antes de testar a ligação.', 'SEM_CHAVE_DE_ACESSO');
    this.contarTeste(tenantId, opcoes.agora ?? Date.now());

    const resultado = cred ? await this.testar(cred, opcoes.tempoLimiteMs ?? TEMPO_LIMITE_TESTE_LIGACAO_MS) : 'INDISPONIVEL';
    await this.auditoria.registrar(ctx, {
      tipo: 'tenant.integracao_testada',
      tenantId,
      entidade: 'tenant',
      entidadeId: tenantId,
      resumo: 'Ligação com o Uppchannel testada.',
      mudancas: { resultado },
    });
    return { resultado, mensagem: MENSAGENS[resultado] };
  }

  private async testar(cred: CredenciaisCanal, tempoLimiteMs: number): Promise<ResultadoLigacao> {
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const esgotado = new Promise<ResultadoLigacao>((resolver) => {
      relogio = setTimeout(() => resolver('INDISPONIVEL'), tempoLimiteMs);
    });
    try {
      return await Promise.race([this.fabrica.obter(CANAL_UPPCHANNEL).catalogo.testarLigacao(cred, { tempoLimiteMs }), esgotado]);
    } catch (erro) {
      this.avisar('falha inesperada', erro);
      return 'INDISPONIVEL';
    } finally {
      clearTimeout(relogio);
    }
  }

  /** Confere e registra sem `await` no meio: pedidos simultâneos não furam o limite. O teste recusado não entra na conta. */
  private contarTeste(tenantId: string, agora: number): void {
    const recentes = (this.testes.get(tenantId) ?? []).filter((t) => agora - t < JANELA_MS);
    if (recentes.length >= LIMITE_TESTES_POR_MINUTO) {
      const aguardarSegundos = Math.max(1, Math.ceil((recentes[0]! + JANELA_MS - agora) / 1000));
      throw new ErroAplicacao('LIMITE_POR_MINUTO', 'Você já testou a ligação várias vezes. Aguarde um minuto e tente de novo.', 429, { aguardarSegundos });
    }
    this.testes.set(tenantId, [...recentes, agora]);
    if (this.testes.size > 1000) for (const [id, marcas] of this.testes) if (marcas.every((t) => agora - t >= JANELA_MS)) this.testes.delete(id);
  }

  /** Só o nome do erro: a mensagem dele pode citar a chave ou a resposta. */
  private avisar(motivo: string, erro: unknown): void {
    this.logger.warn(`Teste da ligação com o Uppchannel: ${motivo} (${erro instanceof Error ? erro.name : 'erro'}).`);
  }
}
