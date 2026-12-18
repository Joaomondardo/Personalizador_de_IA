// Bootstrap de produção: cria a conta Upp (master, id gerado pelo banco), as habilidades IMPLEMENTADAS e as configurações
// padrão (settings). Idempotente: reaplicar não altera nada (ON CONFLICT DO NOTHING, preserva ajustes da Upp).
// Cria também os perfis padrão (sem vínculo com empresas). Não cria empresas de demonstração, provedores, agentes nem usuários. Roda como dono do esquema.
// Uso: npm run bootstrap:upp   (depois das migrações; o ambiente precisa de DATABASE_URL_DONO)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { aplicarCatalogoBase } from './lib/catalogo-base.mjs';
import { criarContaUpp } from './lib/seed-dados.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(aqui, '..', '..', '..', '.env'), quiet: true });

const url = process.env.DATABASE_URL_DONO;
if (!url) throw new Error('Variável DATABASE_URL_DONO ausente no ambiente.');

const cliente = new pg.Client({ connectionString: url });
await cliente.connect();
try {
  await cliente.query('BEGIN');
  const criadas = await criarContaUpp(cliente);
  const { rows } = await cliente.query('SELECT count(*)::int AS n FROM tenants WHERE master');
  if (rows[0].n !== 1) throw new Error(`Esperava exatamente uma conta master e há ${rows[0].n}. Corrija antes de subir a API.`);
  const base = await aplicarCatalogoBase(cliente, { apenasImplementadas: true });
  await cliente.query('COMMIT');
  console.log(criadas ? 'Conta Upp criada.' : 'Conta Upp já existia: nada alterado.');
  console.log('Linhas novas:', JSON.stringify(base));
} catch (erro) {
  await cliente.query('ROLLBACK');
  throw erro;
} finally {
  await cliente.end();
}
