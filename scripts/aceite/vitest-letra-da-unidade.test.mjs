// Erro intermitente do vitest no Windows: "Cannot read properties of undefined (reading 'config')" em todo `describe`.
// Causa: com o diretório atual em `c:\...` (letra minúscula), o Node carrega o vitest por `file:///c:/...` e o Vite resolve o
// `import 'vitest'` do arquivo de teste como `file:///C:/...`. O Node guarda os módulos pelo URL exato: ficam duas cópias do runner,
// e o `describe` do arquivo de teste usa a cópia que não tem runner. O `npm test` da API passa por `scripts/vitest.mjs`, que
// sobe o vitest com a letra maiúscula.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { letraMaiuscula } from '../../painel/api/scripts/vitest.mjs';
import { RAIZ } from './ajudantes-acesso.mjs';

describe('vitest da API com a letra da unidade minúscula', () => {
  it('letraMaiuscula só troca a letra da unidade', () => {
    assert.equal(letraMaiuscula('c:\\Users\\x\\api'), 'C:\\Users\\x\\api');
    assert.equal(letraMaiuscula('C:\\Users\\x\\api'), 'C:\\Users\\x\\api');
    assert.equal(letraMaiuscula('/home/x/api'), '/home/x/api');
    assert.equal(letraMaiuscula('d:/c:/x'), 'D:/c:/x');
  });

  it('npm test roda a partir de c:\\ minúsculo', { skip: process.platform !== 'win32' && 'só no Windows' }, () => {
    const api = join(RAIZ, 'painel', 'api');
    const cwd = api[0].toLowerCase() + api.slice(1);
    const r = spawnSync('npm test -- src/compartilhado/tests/tons.spec.ts', { cwd, shell: true, encoding: 'utf8' });
    const saida = `${r.stdout}${r.stderr}`;
    assert.doesNotMatch(saida, /reading 'config'/);
    assert.equal(r.status, 0, saida);
  });
});
