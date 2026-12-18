// Sobe o vitest com a letra da unidade em maiúscula (Windows). Os argumentos passam direto: `npm test -- <arquivo>`.
// Com o diretório atual em `c:\...`, o Node carregava o vitest por `file:///c:/...` e o Vite resolvia o `import 'vitest'` dos testes
// como `file:///C:/...`: duas cópias do runner, e todo `describe` falhava com "Cannot read properties of undefined (reading 'config')".
// Trocar o diretório dentro do vitest.config não basta: o vitest já foi carregado antes. Teste: scripts/aceite/vitest-letra-da-unidade.test.mjs.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Troca só a letra da unidade no começo do caminho (`c:` → `C:`). */
export function letraMaiuscula(caminho) {
  return caminho.replace(/^[a-z](?=:)/, (letra) => letra.toUpperCase());
}

function rodar() {
  const require = createRequire(import.meta.url);
  const pacote = require.resolve('vitest/package.json');
  const vitest = letraMaiuscula(join(dirname(pacote), require('vitest/package.json').bin.vitest));
  const r = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], { cwd: letraMaiuscula(process.cwd()), stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) rodar();
