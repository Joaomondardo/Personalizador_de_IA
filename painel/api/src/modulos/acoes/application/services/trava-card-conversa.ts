import { Logger } from '@nestjs/common';
import type { ResultadoTrava, TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import type { ChaveVinculoCrm } from '../ports/crm-vinculo-repositorio.port';

/**
 * Quanto uma criação de card espera a outra da MESMA conversa. Menor que o tempo limite de uma chamada ao canal (15 s) de propósito: a criação
 * que segura a trava já gastou parte dele, e esperar mais prende o job do atendimento. Quem não obtém a vez responde "tente de novo" e o
 * pedido é repetido (o vínculo da conversa decide se o card já existe).
 */
export const ESPERA_MAXIMA_TRAVA_CARD_MS = 8_000;
const INTERVALO_TENTATIVA_MS = 150;

/** Chave da trava: a mesma do vínculo (empresa, agente, conversa, `simulado`). A classe `acao-card` tem pool de conexões próprio (ver `trava-postgres.ts`). */
export const chaveTravaCard = (c: ChaveVinculoCrm): string => `acao-card:${c.tenantId}|${c.agenteId}|${c.conversaId}|${c.simulado ? 'simulado' : 'real'}`;

const logger = new Logger('Acoes');
const dormir = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface OpcoesTravaCard {
  esperaMaximaMs?: number;
  intervaloMs?: number;
}

/**
 * Roda `fn` com exclusividade sobre a conversa, entre processos (`pg_try_advisory_lock` em conexão própria, nunca dentro de
 * transação: a chamada ao canal é HTTP). Em vez de bloquear, tenta de tempos em tempos até o prazo: quem desiste não deixa
 * conexão presa nem roda `fn` depois. A trava é solta pela própria `TravaExclusiva`, mesmo se `fn` lançar.
 * `{ obtida: false }` = não conseguiu a vez no prazo (ou sem conexão de trava): `fn` NÃO rodou, nada foi chamado no canal.
 * Erro lançado por `fn` sobe como está. Faltando conexão de trava, registra UM aviso por pedido (não um por tentativa).
 */
export async function sobTravaDoCard<T>(travas: TravaExclusiva, chave: string, fn: () => Promise<T>, opcoes: OpcoesTravaCard = {}): Promise<ResultadoTrava<T>> {
  const prazo = Date.now() + (opcoes.esperaMaximaMs ?? ESPERA_MAXIMA_TRAVA_CARD_MS);
  const intervalo = opcoes.intervaloMs ?? INTERVALO_TENTATIVA_MS;
  let falhaAoObter: unknown;
  let tentativasSemConexao = 0;
  for (;;) {
    let iniciou = false;
    try {
      const r = await travas.tentar(chave, () => {
        iniciou = true;
        return fn();
      });
      if (r.obtida) return r;
    } catch (erro) {
      // Falha de `fn`: sobe. Falha ao obter a trava (sem conexão livre, banco fora): `fn` não rodou, segue tentando até o prazo.
      if (iniciou) throw erro;
      falhaAoObter = erro;
      tentativasSemConexao++;
    }
    if (Date.now() + intervalo >= prazo) {
      if (tentativasSemConexao > 0) {
        logger.warn(`Sem conexão de trava do card: ${tentativasSemConexao} tentativa(s) em ${Math.round((opcoes.esperaMaximaMs ?? ESPERA_MAXIMA_TRAVA_CARD_MS) / 1000)} s; último erro: ${falhaAoObter instanceof Error ? falhaAoObter.message : 'erro'}`);
      }
      return { obtida: false };
    }
    await dormir(intervalo);
  }
}
