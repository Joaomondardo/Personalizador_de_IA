// SEC-D8: a regra de loopback existe em duas cópias (ambiente.ts da API e seed-dados.mjs do seed); a mesma tabela de casos vale para as duas.
// E `aceitaPessoasFicticias` (seed/preparar-banco): só development/test com WEB_URL e bancos em loopback.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ehLoopback as ehLoopbackApi } from '../../../compartilhado/infrastructure/ambiente';

const seedDados = join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'seed-dados.mjs');
const carregar = async () => (await import(/* @vite-ignore */ pathToFileURL(seedDados).href)) as {
  ehLoopback: (e: string) => boolean;
  aceitaPessoasFicticias: (env: Record<string, string | undefined>) => boolean;
};

const CASOS: Array<[string, boolean]> = [
  ['http://127.0.0.1:3100', true],
  ['http://localhost', true],
  ['http://LOCALHOST:3100/x', true],
  ['http://[::1]:5442', true],
  ['postgresql://u:p@127.0.0.1:5442/d', true],
  ['postgresql://u:p@localhost:5442/d', true],
  ['http://127.0.0.2', false],
  ['http://localhost.evil.com', false],
  ['http://evil.com/localhost', false],
  ['postgresql://u:p@banco:5432/x', false],
  ['host=/var/run/postgresql', false],
  ['postgresql:///x?host=/var/run/postgresql', false],
  ['', false],
  ['abc', false],
];

describe('loopback: as duas funções dão o mesmo resultado (SEC-D8)', () => {
  it.each(CASOS)('%s -> %s', async (endereco, esperado) => {
    const seed = await carregar();
    expect(ehLoopbackApi(endereco)).toBe(esperado);
    expect(seed.ehLoopback(endereco)).toBe(esperado);
  });
});

describe('aceitaPessoasFicticias', () => {
  const base = { NODE_ENV: 'development', WEB_URL: 'http://localhost:3100', DATABASE_URL: 'postgresql://x@127.0.0.1:5442/d', DATABASE_URL_DONO: 'postgresql://x@localhost:5442/d' };
  it.each([
    ['development com tudo local', {}, true],
    ['test com tudo local', { NODE_ENV: 'test' }, true],
    ['production', { NODE_ENV: 'production' }, false],
    ['NODE_ENV ausente', { NODE_ENV: undefined }, false],
    ['NODE_ENV staging', { NODE_ENV: 'staging' }, false],
    ['WEB_URL remota', { WEB_URL: 'https://painel.exemplo.com' }, false],
    ['DATABASE_URL remota', { DATABASE_URL: 'postgresql://x@banco.exemplo.com:5432/d' }, false],
    ['DATABASE_URL_DONO remota', { DATABASE_URL_DONO: 'postgresql://x@10.0.0.5:5432/d' }, false],
    ['só o banco do dono, local', { DATABASE_URL: undefined }, true],
    ['sem nenhuma URL de banco', { DATABASE_URL: undefined, DATABASE_URL_DONO: undefined }, false],
    ['production com tudo local', { NODE_ENV: 'production' }, false],
  ] as Array<[string, Record<string, string | undefined>, boolean]>)('%s -> %s', async (_n, alt, esperado) => {
    const seed = await carregar();
    expect(seed.aceitaPessoasFicticias({ ...base, ...alt })).toBe(esperado);
  });
});
