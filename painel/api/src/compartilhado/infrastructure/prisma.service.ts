import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import type { ContextoAcesso } from '../domain/contexto-acesso';
import type { TransacaoCtx } from '../domain/transacao';
import { AMBIENTE, type Ambiente } from './ambiente';
import { drenarTudo } from './encerramento';
import { internaDe, TransacaoInterna } from './transacao-interna';

const TEMPO_MAXIMO_TRANSACAO_MS = 15_000;

interface EventoLogPrisma {
  message?: unknown;
  target?: unknown;
}
interface ClienteComEventos {
  $on(evento: 'warn' | 'error', fn: (e: EventoLogPrisma) => void): void;
}
interface SaidaDeLog {
  warn(msg: string): void;
  error(msg: string): void;
}

/**
 * SEC-B4: o log padrão do Prisma imprime o erro cru do banco (mensagem, DETAIL, valores da linha). Aqui só saem o nível, o alvo
 * (ex.: `quaint::connector::postgres`) e o SQLSTATE, que bastam para diagnosticar. A mensagem nunca é repassada.
 */
export function linhaRedigidaDoPrisma(nivel: 'warn' | 'error', e: EventoLogPrisma): string {
  const texto = typeof e.message === 'string' ? e.message : '';
  const sqlstate = /code: "([0-9A-Z]{5})"/.exec(texto)?.[1] ?? /\b(P\d{4})\b/.exec(texto)?.[1] ?? 'desconhecido';
  const alvo = typeof e.target === 'string' && /^[\w:.-]{1,80}$/.test(e.target) ? e.target : 'desconhecido';
  return `Prisma ${nivel} redigido: sqlstate=${sqlstate} alvo=${alvo}`;
}

export function registrarLogRedigido(cliente: unknown, saida: SaidaDeLog): void {
  const c = cliente as ClienteComEventos;
  c.$on('warn', (e) => saida.warn(linhaRedigidaDoPrisma('warn', e)));
  c.$on('error', (e) => saida.error(linhaRedigidaDoPrisma('error', e)));
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(@Inject(AMBIENTE) ambiente: Ambiente) {
    super({ datasources: { db: { url: ambiente.DATABASE_URL } }, log: [{ emit: 'event', level: 'warn' }, { emit: 'event', level: 'error' }] });
    registrarLogRedigido(this, this.logger);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    // Quem tem trabalho em andamento (worker da fila) termina antes de a conexão cair.
    await drenarTudo();
    await this.$disconnect();
  }

  /**
   * Abre a transação e define o contexto de acesso do banco (RLS) com `set_config(..., true)`,
   * que vale só até o fim da transação. Transação curta: sem chamada externa dentro de `fn`.
   */
  async comContexto<T>(
    ctx: ContextoAcesso,
    fn: (tx: Prisma.TransactionClient, interna: TransacaoInterna) => Promise<T>,
  ): Promise<T> {
    let interna: TransacaoInterna | undefined;
    const resultado = await this.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.tenant_id', ${ctx.tenantId ?? ''}, true), set_config('app.escopo', ${ctx.escopo}, true)`;
        interna = new TransacaoInterna(tx);
        return fn(tx, interna);
      },
      { timeout: TEMPO_MAXIMO_TRANSACAO_MS, maxWait: 5_000 },
    );
    interna?.executarAposCommit((erro) => this.logger.error('Falha ao emitir evento pós-commit', erro));
    return resultado;
  }

  /** Usa a transação recebida ou abre uma nova. É o ponto de entrada dos repositórios. */
  executar<T>(
    ctx: ContextoAcesso,
    t: TransacaoCtx | undefined,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (t) return fn(internaDe(t).cliente);
    return this.comContexto(ctx, (tx) => fn(tx));
  }
}
