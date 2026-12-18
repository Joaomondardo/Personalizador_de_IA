// Gera um .env de desenvolvimento com segredos aleatórios. Nunca sobrescreve um .env existente.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, '.env');
if (existsSync(destino)) {
  console.log('.env já existe. Nada foi alterado.');
  process.exit(0);
}

const hex = (n) => randomBytes(n).toString('hex');
const valores = {
  BANCO_SENHA_DONO: hex(18),
  BANCO_SENHA_PAINEL: hex(18),
  BANCO_SENHA_MOTOR: hex(18),
  SESSAO_SEGREDO: hex(32),
  CHAVE_CREDENCIAIS: randomBytes(32).toString('base64'),
  MOTOR_TOKEN_SERVICO: hex(32),
  GATEWAY_TOKEN_SERVICO: hex(32),
  UPPCHANNEL_SEGREDO_ENTRADA: randomBytes(32).toString('base64url'),
  SEGREDO_ENTRADA_ADMIN: randomBytes(32).toString('base64url'),
  NODE_ENV: 'development',
  MODO_DEMONSTRACAO: 'true',
  MOTOR_MODO: 'demonstracao',
};

let texto = readFileSync(join(raiz, '.env.example'), 'utf8');
for (const [chave, valor] of Object.entries(valores)) {
  texto = texto.replace(new RegExp(`^${chave}=.*$`, 'm'), `${chave}=${valor}`);
}
texto = texto
  .replaceAll('<BANCO_SENHA_DONO>', valores.BANCO_SENHA_DONO)
  .replaceAll('<BANCO_SENHA_PAINEL>', valores.BANCO_SENHA_PAINEL)
  .replaceAll('<BANCO_SENHA_MOTOR>', valores.BANCO_SENHA_MOTOR);

writeFileSync(destino, texto, { mode: 0o600 });
console.log('.env criado em modo demonstração (sem chave de API). Não há login: a entrada é por link assinado (npm run link:gerar).');
