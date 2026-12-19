// Travas do ambiente da régua: só roda contra o banco, a API e o motor da régua, na máquina local.
// As mensagens citam só o NOME da variável, nunca o valor (URLs de banco levam senha).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const VARIAVEIS_DE_BANCO = ['DATABASE_URL_DONO', 'DATABASE_URL', 'MOTOR_DATABASE_URL'];
const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '::1']);
const BANCO_DA_REGUA = '/personalizador_regua';
const PORTA_BANCO = '5452';
const API_PORTA = '3111';
const MOTOR_URL = 'http://127.0.0.1:8110';

function analisarUrl(valor) {
  try {
    const u = new URL(String(valor).trim());
    return { protocolo: u.protocol, host: u.hostname.toLowerCase().replace(/^\[(.*)\]$/, '$1'), porta: u.port, caminho: u.pathname };
  } catch {
    return null;
  }
}

/**
 * Lista os problemas do ambiente. `opcoes.modo` é o modo da rodada ('demonstracao' ou 'real').
 * `REGUA_AMBIENTE_COMUM=1` é a exceção da tarefa 0.4 (banco e portas padrão), e com ela o modo real é recusado.
 */
export function problemasDoAmbiente(env, opcoes = {}) {
  const problemas = [];
  const comum = env.REGUA_AMBIENTE_COMUM === '1';

  for (const nome of VARIAVEIS_DE_BANCO) {
    const valor = env[nome];
    if (!valor || !String(valor).trim()) {
      problemas.push(`${nome}: não definida.`);
      continue;
    }
    const u = analisarUrl(valor);
    if (!u || !u.protocolo.startsWith('postgres')) problemas.push(`${nome}: não é uma URL postgres válida.`);
    else if (!HOSTS_LOCAIS.has(u.host)) problemas.push(`${nome}: o host não é local (localhost, 127.0.0.1 ou ::1).`);
    else if (!comum && (u.porta || '5432') !== PORTA_BANCO) problemas.push(`${nome}: a porta não é ${PORTA_BANCO}.`);
    else if (!comum && u.caminho !== BANCO_DA_REGUA) problemas.push(`${nome}: o banco não é personalizador_regua.`);
  }

  if (!comum && String(env.API_PORTA ?? '').trim() !== API_PORTA) problemas.push(`API_PORTA: precisa ser ${API_PORTA}.`);

  const motor = analisarUrl(env.MOTOR_URL ?? '');
  if (comum) {
    if (!motor || !HOSTS_LOCAIS.has(motor.host)) problemas.push('MOTOR_URL: precisa apontar para a máquina local.');
  } else if (String(env.MOTOR_URL ?? '').trim().replace(/\/$/, '') !== MOTOR_URL) {
    problemas.push(`MOTOR_URL: precisa ser ${MOTOR_URL}.`);
  }

  if (env.GATEWAY_URL !== undefined) {
    const g = analisarUrl(env.GATEWAY_URL);
    if (!g || !HOSTS_LOCAIS.has(g.host)) problemas.push('GATEWAY_URL: precisa apontar para a máquina local.');
    else if (!comum && g.porta !== API_PORTA) problemas.push(`GATEWAY_URL: precisa usar a porta ${API_PORTA}.`);
  }

  if (env.NODE_ENV === 'production') problemas.push('NODE_ENV: a régua não roda com production.');
  if (env.MODO_DEMONSTRACAO !== 'true') problemas.push('MODO_DEMONSTRACAO: precisa ser true (nenhuma chamada ao Uppchannel real).');

  if (comum && opcoes.modo === 'real') problemas.push('REGUA_AMBIENTE_COMUM=1: no ambiente comum só o modo demonstração é permitido.');

  return problemas;
}

export function exigirAmbienteDaRegua(env, opcoes = {}) {
  const problemas = problemasDoAmbiente(env, opcoes);
  if (problemas.length) {
    throw new Error(`A régua recusou o ambiente:\n${problemas.map((p) => `  - ${p}`).join('\n')}`);
  }
}

/** Lê o .env do worktree (o que já estiver no processo tem prioridade, como em scripts/aceite/ajudantes.mjs). Não imprime nada. */
export function lerEnvDaRegua(raiz = RAIZ) {
  const env = {};
  const arquivo = join(raiz, '.env');
  if (existsSync(arquivo)) {
    for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
      const m = linha.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
    }
  }
  return { ...env, ...process.env };
}
