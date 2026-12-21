// Preparação global dos testes de navegador: acha o id da conta Upp, que na v2 é gerado pelo banco (não há id fixo).
// Lê como dono do esquema (DATABASE_URL_DONO do .env da raiz) e só aceita banco local na porta da v2, como a trava dos
// testes da API e dos aceites. O id vai para E2E_COMPANY_UPP, que os processos de teste herdam.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const RAIZ = join(__dirname, '..', '..', '..');

function lerEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  const arquivo = join(RAIZ, '.env');
  if (existsSync(arquivo)) {
    for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
      const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
  }
  return { ...env, ...(process.env as Record<string, string>) };
}

/** Conexão como dono, só com o banco local de desenvolvimento. */
export async function comBancoLocal<T>(usar: (cliente: { query: (sql: string, valores?: unknown[]) => Promise<{ rows: Array<Record<string, string>> }> }) => Promise<T>): Promise<T> {
  const env = lerEnv();
  const url = env.DATABASE_URL_DONO;
  if (!url) throw new Error('DATABASE_URL_DONO ausente no .env: os testes de navegador precisam dele para achar a conta Upp.');
  const alvo = new URL(url);
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(alvo.hostname) || alvo.port !== (env.BANCO_PORTA ?? '5452')) {
    throw new Error('TRAVA DE TESTE: DATABASE_URL_DONO não é o banco local de desenvolvimento da v2.');
  }
  const pg = createRequire(join(RAIZ, 'painel', 'api', 'package.json'))('pg');
  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  try {
    return await usar(cliente);
  } finally {
    await cliente.end();
  }
}

export default async function preparar(): Promise<void> {
  if (process.env.E2E_COMPANY_UPP) return;
  await comBancoLocal(async (cliente) => {
    const { rows } = await cliente.query('SELECT id FROM tenants WHERE master');
    if (rows.length !== 1) throw new Error('A conta Upp ainda não existe neste banco (rode npm run banco:preparar).');
    process.env.E2E_COMPANY_UPP = rows[0].id;
  });
}
