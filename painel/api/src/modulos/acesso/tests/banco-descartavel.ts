// Bancos DESCARTÁVEIS para os testes do livro `upp_role_grants` (tabela imutável: nenhum teste escreve no banco de desenvolvimento).
// Ficam no MESMO servidor local de desenvolvimento (porta 5452, já validada pela trava de banco de teste), com o nome `teste_0047_<rodada>_*`:
//   - UM modelo por execução do vitest, migrado do zero uma única vez (`prisma migrate deploy`) pelo primeiro arquivo de teste que precisar;
//   - cada arquivo de teste recebe UMA cópia do modelo (`CREATE DATABASE ... TEMPLATE`) e, entre um teste e outro, a devolve ao estado de
//     cópia nova com `limpo()`: apaga as linhas, zera as sequências e confere o esquema. Só quando o teste mexeu no esquema vem cópia nova.
// Nenhum banco é removido aqui: `DROP DATABASE` força um checkpoint do servidor inteiro e, feito a cada teste, travava os outros arquivos de
// teste (ver compartilhado/tests/bancos-da-rodada.ts). A remoção é do `vitest.global.ts`, depois do último teste.
// O banco `personalizador` nunca é aberto para escrita aqui: a conexão com ele só serve para criar os bancos descartáveis.
import { exec } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { inject } from 'vitest';
import { PREFIXO_BANCO_DESCARTAVEL as PREFIXO } from '../../../compartilhado/tests/bancos-da-rodada';

const executar = promisify(exec);
const apiDir = join(__dirname, '..', '..', '..', '..');
const MODELO_PRONTO = 'modelo pronto';

function urlParaBanco(base: string, banco: string): string {
  const u = new URL(base);
  u.pathname = `/${banco}`;
  return u.toString();
}

function exigirUrl(nome: 'DATABASE_URL' | 'DATABASE_URL_DONO' | 'MOTOR_DATABASE_URL'): string {
  const v = process.env[nome];
  if (!v) throw new Error(`${nome} ausente: os testes de integração exigem o banco de desenvolvimento local.`);
  return v;
}

export interface BancoTeste {
  nome: string;
  urlDono: string;
  urlPainel: string;
  urlMotor: string;
}

/**
 * "Retrato" do esquema: um resumo (md5) de tudo o que um teste poderia mudar além das linhas: funções e seus privilégios, tabelas, colunas,
 * restrições, índices, gatilhos (e se estão ligados), políticas de isolamento, esquemas, tipos, extensões, sequências e configurações do banco.
 * Depois da limpeza ele tem de ser IGUAL ao da cópia recém-criada; se não for, o banco é abandonado e o teste recebe uma cópia nova.
 */
const RETRATO = `
SELECT md5(string_agg(parte, '/' ORDER BY ordem)) AS retrato FROM (
  SELECT 1 AS ordem, coalesce(md5(string_agg(concat_ws('|', p.oid::regprocedure, pg_get_functiondef(p.oid), p.proowner::regrole, coalesce(p.proacl::text, '-')), E'\\n' ORDER BY p.oid::regprocedure::text)), '') AS parte
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND p.prokind IN ('f', 'p')
  UNION ALL
  SELECT 2, coalesce(md5(string_agg(concat_ws('|', c.oid::regclass, c.relkind, c.relpersistence, c.relrowsecurity, c.relforcerowsecurity, c.relowner::regrole, coalesce(c.relacl::text, '-'), coalesce(c.reloptions::text, '-')), E'\\n' ORDER BY c.oid::regclass::text)), '')
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_toast'
  UNION ALL
  SELECT 3, coalesce(md5(string_agg(concat_ws('|', a.attrelid::regclass, a.attnum, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated, coalesce(pg_get_expr(d.adbin, d.adrelid), '-'), coalesce(a.attacl::text, '-')), E'\\n' ORDER BY a.attrelid::regclass::text, a.attnum)), '')
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_toast' AND a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT 4, coalesce(md5(string_agg(concat_ws('|', k.conrelid::regclass, k.contypid::regtype, k.conname, pg_get_constraintdef(k.oid), k.convalidated), E'\\n' ORDER BY k.conrelid::regclass::text, k.contypid::regtype::text, k.conname)), '')
    FROM pg_constraint k JOIN pg_namespace n ON n.oid = k.connamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
  UNION ALL
  SELECT 5, coalesce(md5(string_agg(concat_ws('|', pg_get_indexdef(i.indexrelid), i.indisvalid, i.indisready), E'\\n' ORDER BY i.indexrelid::regclass::text)), '')
    FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_toast'
  UNION ALL
  SELECT 6, coalesce(md5(string_agg(concat_ws('|', t.tgrelid::regclass, pg_get_triggerdef(t.oid), t.tgenabled), E'\\n' ORDER BY t.tgrelid::regclass::text, t.tgname)), '')
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
  UNION ALL
  SELECT 7, coalesce(md5(string_agg(concat_ws('|', schemaname, tablename, policyname, permissive, roles::text, cmd, coalesce(qual, '-'), coalesce(with_check, '-')), E'\\n' ORDER BY schemaname, tablename, policyname)), '')
    FROM pg_policies
  UNION ALL
  SELECT 8, coalesce(md5(string_agg(concat_ws('|', nspname, nspowner::regrole, coalesce(nspacl::text, '-')), E'\\n' ORDER BY nspname)), '')
    FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname <> 'information_schema'
  UNION ALL
  SELECT 9, coalesce(md5(string_agg(concat_ws('|', y.oid::regtype, y.typtype, y.typowner::regrole, coalesce(y.typacl::text, '-')), E'\\n' ORDER BY y.oid::regtype::text)), '')
    FROM pg_type y JOIN pg_namespace n ON n.oid = y.typnamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname !~ '^pg_toast'
  UNION ALL
  SELECT 10, coalesce(md5(string_agg(concat_ws('|', enumtypid::regtype, enumsortorder, enumlabel), E'\\n' ORDER BY enumtypid::regtype::text, enumsortorder)), '')
    FROM pg_enum
  UNION ALL
  SELECT 11, coalesce(md5(string_agg(concat_ws('|', extname, extversion), E'\\n' ORDER BY extname)), '') FROM pg_extension
  UNION ALL
  SELECT 12, coalesce(md5(string_agg(concat_ws('|', schemaname, sequencename, start_value, increment_by, coalesce(last_value::text, '-')), E'\\n' ORDER BY schemaname, sequencename)), '')
    FROM pg_sequences
  UNION ALL
  SELECT 13, coalesce(md5(string_agg(concat_ws('|', defaclrole::regrole, defaclnamespace, defaclobjtype, defaclacl::text), E'\\n' ORDER BY defaclrole::regrole::text, defaclnamespace, defaclobjtype)), '')
    FROM pg_default_acl
  UNION ALL
  SELECT 14, coalesce(md5(string_agg(concat_ws('|', c.oid::regclass, pg_get_viewdef(c.oid)), E'\\n' ORDER BY c.oid::regclass::text)), '')
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND c.relkind IN ('v', 'm')
  UNION ALL
  SELECT 15, coalesce(md5(string_agg(concat_ws('|', s.setrole, s.setconfig::text), E'\\n' ORDER BY s.setrole)), '')
    FROM pg_db_role_setting s WHERE s.setdatabase = (SELECT oid FROM pg_database WHERE datname = current_database())
  UNION ALL
  SELECT 16, coalesce(md5(string_agg(concat_ws('|', evtname, evtevent, evtenabled, evtfoid::regproc), E'\\n' ORDER BY evtname)), '') FROM pg_event_trigger
) partes`;

async function retratoDe(c: pg.Client): Promise<string> {
  const r = await c.query<{ retrato: string }>(RETRATO);
  return r.rows[0]!.retrato;
}

export class FabricaDeBancos {
  private admin: pg.Client | undefined;
  private readonly rodada = inject('rodadaDeTeste');
  private readonly modelo = `${PREFIXO}${this.rodada}_modelo`;
  /** Retrato do esquema de cada cópia, tirado logo depois de criada. */
  private readonly retratos = new Map<string, string>();

  async iniciar(): Promise<void> {
    if (!/^[a-f0-9]+$/.test(this.rodada ?? '')) throw new Error('rodada de teste ausente: o vitest precisa rodar com o `globalSetup` de vitest.config.mts.');
    this.admin = await conectar(exigirUrl('DATABASE_URL_DONO'));
    await this.garantirModelo();
  }

  private exigirAdmin(): pg.Client {
    if (!this.admin) throw new Error('chame iniciar() antes de pedir um banco de teste');
    return this.admin;
  }

  /**
   * O modelo é um só para a execução inteira. Uma trava consultiva de sessão faz os arquivos de teste que chegam ao mesmo tempo esperarem
   * aqui enquanto o primeiro migra; os demais já o encontram pronto (o comentário do banco marca "pronto", e só é gravado depois da migração).
   */
  private async garantirModelo(): Promise<void> {
    const admin = this.exigirAdmin();
    await admin.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [this.modelo]);
    try {
      const r = await admin.query<{ marca: string | null }>(`SELECT shobj_description(oid, 'pg_database') AS marca FROM pg_database WHERE datname = $1`, [this.modelo]);
      if (r.rows[0]?.marca === MODELO_PRONTO) return;
      // Existe sem a marca: quem o criava morreu no meio da migração. Só neste caso há remoção fora do fim da rodada.
      if (r.rows.length > 0) await admin.query(`DROP DATABASE ${this.modelo} WITH (FORCE)`);
      await admin.query(`CREATE DATABASE ${this.modelo}`);
      await executar('npx prisma migrate deploy', {
        cwd: apiDir,
        env: { ...process.env, DATABASE_URL: urlParaBanco(exigirUrl('DATABASE_URL_DONO'), this.modelo) },
      });
      await admin.query(`COMMENT ON DATABASE ${this.modelo} IS '${MODELO_PRONTO}'`);
    } finally {
      await admin.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [this.modelo]);
    }
  }

  private banco(nome: string): BancoTeste {
    return {
      nome,
      urlDono: urlParaBanco(exigirUrl('DATABASE_URL_DONO'), nome),
      urlPainel: urlParaBanco(exigirUrl('DATABASE_URL'), nome),
      urlMotor: urlParaBanco(exigirUrl('MOTOR_DATABASE_URL'), nome),
    };
  }

  /** Cópia migrada e vazia do modelo. */
  async novo(): Promise<BancoTeste> {
    const nome = `${PREFIXO}${this.rodada}_${randomBytes(5).toString('hex')}`;
    await this.exigirAdmin().query(`CREATE DATABASE ${nome} TEMPLATE ${this.modelo}`);
    const b = this.banco(nome);
    const c = await conectar(b.urlDono);
    try {
      this.retratos.set(nome, await retratoDe(c));
    } finally {
      await c.end().catch(() => undefined);
    }
    return b;
  }

  /** Banco vazio, sem nenhuma migração (para o teste "0047 não aplicada"). */
  async vazio(): Promise<BancoTeste> {
    const nome = `${PREFIXO}${this.rodada}_vazio_${randomBytes(4).toString('hex')}`;
    await this.exigirAdmin().query(`CREATE DATABASE ${nome}`);
    return this.banco(nome);
  }

  /**
   * Banco no estado de uma cópia nova do modelo, para o próximo teste. Reaproveita `atual` quando a limpeza o devolve a esse estado
   * (o caso normal: o teste só gravou linhas); senão entrega uma cópia nova e `atual` fica para a remoção do fim da rodada.
   */
  async limpo(atual?: BancoTeste): Promise<BancoTeste> {
    if (atual && (await this.restaurar(atual))) return atual;
    return this.novo();
  }

  /** Devolve `true` só se o banco ficou comprovadamente igual a uma cópia nova. Qualquer dúvida ou erro: `false` (o chamador pega outra cópia). */
  private async restaurar(b: BancoTeste): Promise<boolean> {
    const original = this.retratos.get(b.nome);
    if (!original) return false;
    let c: pg.Client | undefined;
    try {
      c = await conectar(b.urlDono);
      // 1. Sessões que o teste anterior deixou abertas (transação pendurada, trava consultiva). Espera cada uma sair de fato.
      const sessoes = await c.query<{ saiu: boolean }>(
        `SELECT pg_terminate_backend(pid, 5000) AS saiu FROM pg_stat_activity
          WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'`,
      );
      if (sessoes.rows.some((s) => !s.saiu)) return false;
      // 2. Linhas de todas as tabelas. `session_replication_role = replica` (só superusuário, só nesta transação) deixa de disparar os gatilhos
      //    de imutabilidade e as chaves estrangeiras: é o único jeito de esvaziar o livro, e por isso só existe aqui, em banco descartável.
      const tabelas = await c.query<{ apagar: string | null }>(
        `SELECT string_agg(format('DELETE FROM %I.%I', schemaname, tablename), '; ') AS apagar FROM pg_tables
          WHERE schemaname NOT IN ('pg_catalog', 'information_schema') AND tablename <> '_prisma_migrations'`,
      );
      await c.query(`BEGIN; SET LOCAL lock_timeout = '5s'; SET LOCAL session_replication_role = 'replica'; ${tabelas.rows[0]?.apagar ?? 'SELECT 1'}; COMMIT`);
      // 3. Sequências de volta ao começo (a `ordem` do livro vem de uma).
      await c.query(`SELECT setval(format('%I.%I', schemaname, sequencename)::regclass, start_value, false) FROM pg_sequences WHERE last_value IS NOT NULL`);
      // 4. O esquema tem de ser o mesmo da cópia recém-criada.
      return (await retratoDe(c)) === original;
    } catch {
      return false;
    } finally {
      await c?.end().catch(() => undefined);
    }
  }

  /** Fecha a conexão desta fábrica. Os bancos ficam: quem os remove é o `vitest.global.ts`, depois do último teste. */
  async encerrar(): Promise<void> {
    await this.admin?.end().catch(() => undefined);
    this.admin = undefined;
  }
}

export async function conectar(url: string): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: url });
  // Sessão derrubada pelo servidor com o cliente parado (limpeza entre testes, remoção do banco no fim) chega como evento `error`. Sem ouvinte,
  // o Node o trata como erro não capturado e a rodada inteira falha por causa de um cliente que ninguém mais usa; a próxima consulta nele falha normalmente.
  c.on('error', () => undefined);
  await c.connect();
  return c;
}

/** Roda `fn` numa transação como o painel (`painel_app`) com o escopo informado; confirma ao fim. Rejeita com o erro do banco (a transação é desfeita). */
export async function comoPainel<T>(c: pg.Client, fn: () => Promise<T>, escopo: 'global' | 'tenant' = 'global', tenantId = ''): Promise<T> {
  await c.query('BEGIN');
  try {
    await c.query("SELECT set_config('app.escopo', $1, true), set_config('app.tenant_id', $2, true)", [escopo, tenantId]);
    const r = await fn();
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  }
}

const INSERIR = `INSERT INTO upp_role_grants (pessoa_id, pessoa_rotulo, acao, papel, responsavel_pessoa_id, responsavel, motivo)
                 VALUES ($1, $2, $3, 'MASTER', $4, $5, 'motivo de teste')`;

export function inserir(c: pg.Client, pessoa: string, acao: 'CONCEDER' | 'REVOGAR', responsavelPessoa: string | null, responsavel = 'Responsavel de teste') {
  return c.query(INSERIR, [pessoa, acao === 'CONCEDER' ? `Rotulo ${pessoa}` : null, acao, responsavelPessoa, responsavel]);
}

/** Primeiro MASTER pelo caminho do bootstrap (dono, sem responsável, livro sem vigentes). */
export function bootstrapDireto(dono: pg.Client, pessoa: string) {
  return inserir(dono, pessoa, 'CONCEDER', null, 'operador: teste');
}

/** Concede/revoga como `painel_app` em escopo global, com responsável MASTER vigente. */
export async function pelaApi(painel: pg.Client, pessoa: string, acao: 'CONCEDER' | 'REVOGAR', responsavelPessoa: string) {
  return comoPainel(painel, () => inserir(painel, pessoa, acao, responsavelPessoa));
}

/** Espera (até `ms`) haver `n` sessões esperando pela trava consultiva do livro no banco `nome`. */
export async function esperarEsperandoTrava(observador: pg.Client, nome: string, n = 1, ms = 10000): Promise<void> {
  const fim = Date.now() + ms;
  for (;;) {
    const r = await observador.query(
      `SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND database = (SELECT oid FROM pg_database WHERE datname = $1)`,
      [nome],
    );
    if (r.rows[0].n >= n) return;
    if (Date.now() > fim) throw new Error(`ninguém esperou pela trava (esperados ${n}, vistos ${r.rows[0].n})`);
    await new Promise((res) => setTimeout(res, 50));
  }
}

export const CHAVE_TRAVA = "pg_advisory_xact_lock(hashtextextended('upp_role_grants', 0))";
