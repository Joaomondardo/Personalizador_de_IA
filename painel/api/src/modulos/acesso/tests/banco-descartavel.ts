// Banco DESCARTÁVEL para os testes do livro `upp_role_grants` (tabela imutável: nenhum teste escreve no banco de desenvolvimento).
// Cria, dentro do MESMO servidor local de desenvolvimento (porta 5452, já validada pela trava de banco de teste), um banco temporário
// `teste_0047_<hex>` migrado do zero (prisma migrate deploy) e, a partir dele, um banco-modelo; cada teste recebe uma cópia nova (CREATE DATABASE ... TEMPLATE).
// Tudo é removido no fim (DROP DATABASE ... WITH (FORCE)). O banco `personalizador` nunca é aberto para escrita aqui: só o servidor é usado para CREATE/DROP.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';

const PREFIXO = 'teste_0047_';
const apiDir = join(__dirname, '..', '..', '..', '..');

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

export class FabricaDeBancos {
  private readonly admin = new pg.Client({ connectionString: exigirUrl('DATABASE_URL_DONO') });
  private modelo = '';
  private criados: string[] = [];

  async iniciar(): Promise<void> {
    await this.admin.connect();
    await this.varrerOrfaos();
    this.modelo = `${PREFIXO}modelo_${randomBytes(4).toString('hex')}`;
    await this.admin.query(`CREATE DATABASE ${this.modelo}`);
    this.criados.push(this.modelo);
    const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
    execFileSync(npx, ['prisma', 'migrate', 'deploy'], {
      cwd: apiDir,
      stdio: 'ignore',
      env: { ...process.env, DATABASE_URL: urlParaBanco(exigirUrl('DATABASE_URL_DONO'), this.modelo) },
      shell: process.platform === 'win32',
    });
  }

  /**
   * Remove bancos `teste_0047_*` ÓRFÃOS de execuções anteriores que morreram (processo morto, `afterAll` cortado pelo `hookTimeout`):
   * sem nenhuma conexão e criados há mais de 30 minutos (execuções paralelas em andamento nunca são tocadas). Melhor esforço: sem
   * permissão para `pg_stat_file` (papel sem superusuário), apenas não varre.
   */
  private async varrerOrfaos(): Promise<void> {
    try {
      const r = await this.admin.query<{ datname: string }>(
        `SELECT d.datname FROM pg_database d
          WHERE d.datname LIKE 'teste\_0047\_%'
            AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = d.datname)
            AND (pg_stat_file('base/' || d.oid || '/PG_VERSION')).modification < now() - interval '30 minutes'`,
      );
      for (const { datname } of r.rows) await this.admin.query(`DROP DATABASE IF EXISTS ${datname} WITH (FORCE)`).catch(() => undefined);
    } catch {
      /* sem varredura */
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
    const nome = `${PREFIXO}${randomBytes(5).toString('hex')}`;
    await this.admin.query(`CREATE DATABASE ${nome} TEMPLATE ${this.modelo}`);
    this.criados.push(nome);
    return this.banco(nome);
  }

  /** Banco vazio, sem nenhuma migração (para o teste "0047 não aplicada"). */
  async vazio(): Promise<BancoTeste> {
    const nome = `${PREFIXO}vazio_${randomBytes(4).toString('hex')}`;
    await this.admin.query(`CREATE DATABASE ${nome}`);
    this.criados.push(nome);
    return this.banco(nome);
  }

  async descartar(nome: string): Promise<void> {
    if (!nome.startsWith(PREFIXO)) throw new Error('recusado: só bancos de teste descartáveis podem ser removidos');
    await this.admin.query(`DROP DATABASE IF EXISTS ${nome} WITH (FORCE)`);
    this.criados = this.criados.filter((n) => n !== nome);
  }

  async encerrar(): Promise<void> {
    for (const n of [...this.criados].reverse()) await this.descartar(n).catch(() => undefined);
    await this.admin.end().catch(() => undefined);
  }
}

export async function conectar(url: string): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: url });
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
