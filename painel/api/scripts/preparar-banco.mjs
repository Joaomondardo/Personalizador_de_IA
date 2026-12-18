// Prepara o banco: cria os papéis de acesso com as senhas do ambiente, aplica as migrações
// como dono do esquema e roda o seed. Idempotente.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { aceitaPessoasFicticias, definirSinalPessoasFicticias } from './lib/seed-dados.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(aqui, '..', '..', '..', '.env') });

function exigir(nome) {
  const v = process.env[nome];
  if (!v) throw new Error(`Variável ${nome} ausente no .env`);
  return v;
}

const dono = exigir('DATABASE_URL_DONO');
const papeis = [
  { nome: 'painel_app', url: exigir('DATABASE_URL') },
  { nome: 'motor_app', url: exigir('MOTOR_DATABASE_URL') },
];

const cliente = new pg.Client({ connectionString: dono });
await cliente.connect();
for (const papel of papeis) {
  const senha = decodeURIComponent(new URL(papel.url).password);
  const literal = cliente.escapeLiteral(senha);
  const existe = await cliente.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [papel.nome]);
  await cliente.query(
    existe.rowCount
      ? `ALTER ROLE ${papel.nome} LOGIN PASSWORD ${literal}`
      : `CREATE ROLE ${papel.nome} LOGIN PASSWORD ${literal}`,
  );
}
// As tabelas do checkpointer nascem no esquema "motor", fora das tabelas de negócio.
await cliente.query('ALTER ROLE motor_app SET search_path = motor, public');
await cliente.end();
console.log('Papéis painel_app e motor_app prontos.');

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(npx, ['prisma', 'migrate', 'deploy'], {
  cwd: join(aqui, '..'),
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: dono },
  shell: process.platform === 'win32',
});

// Sinal de ambiente das pessoas fictícias: fora de development/test com loopback é SEMPRE false, mesmo que um dump de
// desenvolvimento tenha sido restaurado aqui. Em desenvolvimento, quem o liga é o seed.
if (!aceitaPessoasFicticias()) {
  const dono2 = new pg.Client({ connectionString: dono });
  await dono2.connect();
  try {
    await definirSinalPessoasFicticias(dono2, false);
  } finally {
    await dono2.end();
  }
  console.log('Pessoas fictícias não aceitas neste ambiente (sinal falso).');
}

if (!process.argv.includes('--sem-seed')) {
  // Seed completo (empresas e perfis de demonstração) só em development/test; fora disso, só a conta Upp.
  const completo = ['development', 'test'].includes(process.env.NODE_ENV ?? '');
  execFileSync(process.execPath, [join(aqui, completo ? 'seed.mjs' : 'bootstrap-upp.mjs')], { stdio: 'inherit' });
}
