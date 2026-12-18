import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { type CanalFactory, TIPOS_CANAL, type TipoCanal } from '../../domain/canal';
import { CANAL_FACTORY } from '../ports/canal-factory.port';
import { ObterCredenciaisCanalUseCase } from './obter-credenciais-canal.use-case';

/** Teto da consulta inteira (credenciais, limite de taxa e chamada): a tela não pode esperar o tempo limite do envio (15 s). */
export const TEMPO_LIMITE_TELEFONE_SESSAO_MS = 4_000;

/**
 * Telefone do contato de uma sessão do canal, para a tela Conversas da Upp (conversas gravadas antes de o rastro guardar o número).
 * Só leitura: nada é gravado. O canal decide se sabe responder (Strategy): o Uppchannel consulta a sessão; o simulado devolve `null`.
 * NUNCA lança: tipo de canal desconhecido, empresa sem token, recusa, tempo esgotado ou formato desconhecido dão `null`.
 * Sem log do número nem do token; a falha registra só o nome do erro.
 */
@Injectable()
export class ConsultarTelefoneSessaoUseCase {
  private readonly logger = new Logger('Canais');

  constructor(
    @Inject(CANAL_FACTORY) private readonly fabrica: CanalFactory,
    private readonly credenciais: ObterCredenciaisCanalUseCase,
  ) {}

  async executar(ctx: ContextoAcesso, canalTipo: string, conversaId: string, tempoLimiteMs = TEMPO_LIMITE_TELEFONE_SESSAO_MS): Promise<string | null> {
    if (!(TIPOS_CANAL as readonly string[]).includes(canalTipo)) return null;
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const esgotado = new Promise<null>((resolver) => {
      relogio = setTimeout(() => resolver(null), tempoLimiteMs);
    });
    try {
      return await Promise.race([this.consultar(ctx, canalTipo as TipoCanal, conversaId, tempoLimiteMs), esgotado]);
    } catch (erro) {
      this.logger.warn(`Telefone da sessão não consultado no canal (${erro instanceof Error ? erro.name : 'erro'}).`);
      return null;
    } finally {
      clearTimeout(relogio);
    }
  }

  private async consultar(ctx: ContextoAcesso, tipo: TipoCanal, conversaId: string, tempoLimiteMs: number): Promise<string | null> {
    const canal = this.fabrica.obter(tipo);
    const cred = await this.credenciais.executar(ctx, ctx.exigirTenant());
    return canal.acoes.telefoneDaSessao(cred, conversaId, { tempoLimiteMs });
  }
}
