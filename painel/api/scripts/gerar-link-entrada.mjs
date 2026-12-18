// Gera um link de entrada ASSINADO para testes (faz o papel do UppChannel; para a conta Upp, o do operador com o segredo de administrador).
// O segredo vem do .env e nunca é impresso.
// Uso: node scripts/gerar-link-entrada.mjs <company-uuid | upp> [--pessoa-id ID] [--pessoa-nome "Nome"] [--validade-s 120] [--conta-upp]
// A conta Upp não tem id fixo. "upp" no lugar do uuid busca o id dela no banco (precisa de DATABASE_URL_DONO).
// Com um uuid, o script consulta o banco para saber se é a conta Upp; sem acesso ao banco, diga com --conta-upp.
// Formato assinado (v1): HMAC-SHA256 hex de "v1|<company minúsculo>|<exp>|<nonce>|<pessoaId>|<pessoaNome>".
import { createHmac, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const aqui = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(aqui, '..', '..', '..', '.env'), quiet: true });

const args = process.argv.slice(2);
let company = (args[0] ?? '').trim().toLowerCase();
const opcao = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? (args[i + 1] ?? '') : '';
};
const pedeContaUpp = company === 'upp';
if (!pedeContaUpp && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(company)) {
  console.error('Informe o uuid da conta (ou "upp"): node scripts/gerar-link-entrada.mjs <company-uuid | upp> [--pessoa-id ID] [--pessoa-nome Nome] [--validade-s 120] [--conta-upp]');
  process.exit(1);
}

/** Id da conta Upp (a única com `master`), lido do banco como dono do esquema. `undefined` = sem acesso ao banco; `null` = ainda não criada. */
async function idDaContaUppNoBanco() {
  const url = process.env.DATABASE_URL_DONO;
  if (!url) return undefined;
  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  try {
    return (await cliente.query('SELECT id FROM tenants WHERE master')).rows[0]?.id ?? null;
  } finally {
    await cliente.end();
  }
}

// A conta Upp só aceita o segredo de ADMINISTRADOR; as contas cliente, só o do UppChannel. Quem decide de verdade é a API:
// um link assinado com o segredo errado é recusado.
let contaUpp = args.includes('--conta-upp');
if (pedeContaUpp || !contaUpp) {
  const idUpp = await idDaContaUppNoBanco();
  if (pedeContaUpp) {
    if (!idUpp) {
      console.error(idUpp === null ? 'A conta Upp ainda não existe neste banco (rode npm run banco:preparar).' : 'DATABASE_URL_DONO ausente: informe o uuid da conta Upp e --conta-upp.');
      process.exit(1);
    }
    company = idUpp;
    contaUpp = true;
  } else if (idUpp) {
    contaUpp = company === idUpp;
  }
}
const nomeDoSegredo = contaUpp ? 'SEGREDO_ENTRADA_ADMIN' : 'UPPCHANNEL_SEGREDO_ENTRADA';
const segredo = process.env[nomeDoSegredo];
if (!segredo || segredo.length < 32) {
  console.error(`${nomeDoSegredo} ausente ou curto demais no .env.`);
  process.exit(1);
}
if (contaUpp && !(opcao('--pessoa-id') || process.env.LINK_PESSOA_ID)) {
  console.error('A conta Upp exige --pessoa-id (ou LINK_PESSOA_ID): sem a pessoa, o link é recusado.');
  process.exit(1);
}
const validade = Number(opcao('--validade-s') || 120);
const exp = Math.floor(Date.now() / 1000) + (Number.isFinite(validade) ? Math.min(Math.max(validade, 10), 300) : 120);
const nonce = randomBytes(16).toString('base64url');
// LINK_PESSOA_ID (ambiente) evita pôr o id na linha de comando (ps, docker inspect, histórico): gerar-link.sh --pessoa-id-terminal.
const pessoaId = opcao('--pessoa-id') || process.env.LINK_PESSOA_ID || '';
// LINK_PESSOA_NOME (ambiente): mesmo motivo; gerar-link.sh --pessoa-nome-terminal.
const pessoaNome = opcao('--pessoa-nome') || process.env.LINK_PESSOA_NOME || '';
const sig = createHmac('sha256', segredo).update(['v1', company, exp, nonce, pessoaId, pessoaNome].join('|')).digest('hex');

const web = (process.env.WEB_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const q = new URLSearchParams({ company, exp: String(exp), nonce, sig });
if (pessoaId) q.set('pessoaId', pessoaId);
if (pessoaNome) q.set('pessoaNome', pessoaNome);
console.log(`${web}/entrar?${q.toString()}`);
