// As Apis dos módulos são interface + Symbol com o mesmo nome. Num construtor, sem `@Inject(...)`, o compilador da produção (tsc) grava `Object`
// e a API não sobe; o SWC dos testes grava o Symbol e tudo passa. Por isso a conferência é no texto do código.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const raiz = join(__dirname, '..', '..');
const arquivos = readdirSync(raiz, { recursive: true, encoding: 'utf8' }).filter((a) => a.endsWith('.ts') && !/[\\/]tests[\\/]/.test(a));

it('toda Api de módulo recebida no construtor leva @Inject', () => {
  const textos = arquivos.map((a) => [a, readFileSync(join(raiz, a), 'utf8')] as const);
  const simbolos = new Set(textos.flatMap(([, t]) => [...t.matchAll(/export const (\w+) = Symbol\(/g)].map((m) => m[1]!)));
  expect(simbolos.has('CanaisApi')).toBe(true);
  const semInject = textos.flatMap(([a, t]) => t.split('\n').filter((l) => simbolos.has(/^\s*(?:private|protected|public) readonly \w+: (\w+),?$/.exec(l)?.[1] ?? '')).map((l) => `${a}: ${l.trim()}`));
  expect(semInject).toEqual([]);
});
