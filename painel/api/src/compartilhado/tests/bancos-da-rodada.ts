// Bancos DESCARTÁVEIS de uma rodada de testes (`teste_0047_<rodada>_*`), vistos pelo processo principal do vitest (`vitest.global.ts`).
// Os arquivos de teste só CRIAM esses bancos (modulos/acesso/tests/banco-descartavel.ts); quem REMOVE é este módulo, depois do último teste.
// Motivo: no Postgres, cada `DROP DATABASE` força um checkpoint do servidor inteiro, que só termina depois de gravar em disco (fsync) todos os
// arquivos criados desde o checkpoint anterior. Com a remoção no meio da rodada, esse checkpoint segurava a criação e a remoção de banco dos
// outros arquivos de teste e atrasava a confirmação de toda transação do servidor; no fim da rodada, ninguém mais depende dele.
import pg from 'pg';
import { exigirBancoDeTesteLocal } from './trava-banco-teste';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Identificador da execução do vitest: entra no nome de todo banco descartável que ela cria. */
    rodadaDeTeste: string;
  }
}

export const PREFIXO_BANCO_DESCARTAVEL = 'teste_0047_';
const NOME_VALIDO = /^teste_0047_[a-z0-9_]+$/;
/** `_` é curinga no LIKE: escapado para casar só com o sublinhado. */
const paraLike = (texto: string) => texto.replace(/_/g, '\\_');

/** Conexão de dono com o servidor de desenvolvimento local. Sem URL (testes unitários) ou sem banco no ar, não há o que limpar: devolve `undefined`. */
async function comDono<T>(fn: (dono: pg.Client, url: string) => Promise<T>): Promise<T | undefined> {
  const url = process.env.DATABASE_URL_DONO;
  if (!url) return undefined;
  exigirBancoDeTesteLocal();
  const dono = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  try {
    await dono.connect();
  } catch {
    return undefined;
  }
  try {
    return await fn(dono, url);
  } finally {
    await dono.end().catch(() => undefined);
  }
}

/**
 * Remove os bancos, todos de uma vez, cada um na sua conexão. De uma vez de propósito: antes do checkpoint, cada `DROP DATABASE` cancela a
 * gravação pendente dos arquivos do próprio banco; pedidos juntos, quase nada sobra para o checkpoint gravar. Em fila, o primeiro esperaria
 * a gravação dos arquivos de todos os outros bancos que vão ser apagados logo depois.
 */
async function remover(url: string, nomes: string[]): Promise<string[]> {
  const falhas: string[] = [];
  await Promise.all(
    nomes
      .filter((nome) => NOME_VALIDO.test(nome))
      .map(async (nome) => {
        const c = new pg.Client({ connectionString: url });
        try {
          await c.connect();
          await c.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
        } catch {
          falhas.push(nome);
        } finally {
          await c.end().catch(() => undefined);
        }
      }),
  );
  return falhas;
}

/** Fim da rodada (ou nova execução em modo `--watch`): remove o modelo e todas as cópias que a rodada criou. */
export async function removerBancosDaRodada(rodada: string): Promise<void> {
  if (!/^[a-f0-9]+$/.test(rodada)) return;
  await comDono(async (dono, url) => {
    const r = await dono.query<{ datname: string }>('SELECT datname FROM pg_database WHERE datname LIKE $1', [`${paraLike(`${PREFIXO_BANCO_DESCARTAVEL}${rodada}_`)}%`]);
    const falhas = await remover(url, r.rows.map((l) => l.datname));
    // Sobra só atrasa a limpeza: a próxima execução remove (ver `removerSobrasAntigas`).
    if (falhas.length > 0) console.warn(`Bancos de teste não removidos (${falhas.length}): ficam para a próxima execução.`);
  });
}

/**
 * Remove bancos `teste_0047_*` de execuções anteriores que morreram antes do fim (processo morto, Ctrl+C): só os sem nenhuma conexão e
 * criados há mais de 30 minutos, para nunca tocar em outra execução em andamento. Melhor esforço.
 */
export async function removerSobrasAntigas(): Promise<void> {
  await comDono(async (dono, url) => {
    try {
      const r = await dono.query<{ datname: string }>(
        `SELECT d.datname FROM pg_database d
          WHERE d.datname LIKE $1
            AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = d.datname)
            AND (pg_stat_file('base/' || d.oid || '/PG_VERSION')).modification < now() - interval '30 minutes'`,
        [`${paraLike(PREFIXO_BANCO_DESCARTAVEL)}%`],
      );
      await remover(url, r.rows.map((l) => l.datname));
    } catch {
      /* sem varredura */
    }
  });
}
