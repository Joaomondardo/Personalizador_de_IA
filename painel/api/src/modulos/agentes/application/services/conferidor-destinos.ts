import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { CanaisApi, idDoCanalSeguro } from '../../../canais/application/api/canais.api';
import { type LeitorDestinosCanal, type PendenciaDestino, conferirDestinos } from '../../domain/services/conferir-destinos';

/** Tempo total da conferência no canal. Estourou: tudo vira aviso "não foi possível conferir", sem bloquear. */
export const TEMPO_CONFERENCIA_MS = 6000;

/**
 * Item 3.2: lê no UppChannel (cache de 60 s do módulo canais) se os destinos, etiquetas, painel, etapas e motivos configurados ainda existem.
 * Nunca lança: sem token, canal fora do ar ou resposta inesperada viram aviso não bloqueante.
 */
@Injectable()
export class ConferidorDestinos {
  private readonly logger = new Logger('ConferidorDestinos');

  constructor(@Inject(CanaisApi) private readonly canais: CanaisApi) {}

  async conferir(ctx: ContextoAcesso, config: unknown, tempoMs: number = TEMPO_CONFERENCIA_MS): Promise<PendenciaDestino[]> {
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const prazo = new Promise<never>((_, rejeitar) => {
      relogio = setTimeout(() => rejeitar(new Error('tempo esgotado')), tempoMs);
    });
    prazo.catch(() => undefined);
    const comPrazo = <T>(p: Promise<T>): Promise<T> => Promise.race([p, prazo]);
    const leitor: LeitorDestinosCanal = {
      listar: async (recurso) => (await comPrazo(this.canais.listarCatalogo(ctx, recurso))).itens,
      painel: async (painelId) => {
        if (!idDoCanalSeguro(painelId)) throw new Error('id de painel inválido');
        const p = await comPrazo(this.canais.obterPainelCrm(ctx, painelId));
        return { etapas: p.etapas, motivosPerda: p.motivosPerda };
      },
    };
    try {
      return await conferirDestinos(config, leitor);
    } catch (erro) {
      // `conferirDestinos` não lança; isto cobre só um defeito inesperado: nunca bloqueia a publicação por isso.
      this.logger.warn(`Conferência dos destinos falhou (${erro instanceof Error ? erro.name : 'erro'}).`);
      return [];
    } finally {
      clearTimeout(relogio);
    }
  }
}
