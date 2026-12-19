import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exigirAmbienteDaRegua, problemasDoAmbiente } from '../src/ambiente.mjs';

const URL_BANCO = 'postgresql://upp_dono:segredo123@127.0.0.1:5452/personalizador_regua';
const certo = () => ({
  DATABASE_URL_DONO: URL_BANCO,
  DATABASE_URL: URL_BANCO.replace('upp_dono', 'upp_app'),
  MOTOR_DATABASE_URL: URL_BANCO.replace('upp_dono', 'upp_motor'),
  API_PORTA: '3111',
  MOTOR_URL: 'http://127.0.0.1:8110',
  GATEWAY_URL: 'http://127.0.0.1:3111/internal/acoes',
  NODE_ENV: 'development',
  MODO_DEMONSTRACAO: 'true',
});

const semValores = (problemas, env) => {
  for (const p of problemas) {
    for (const v of Object.values(env)) {
      if (v.includes('://')) assert.ok(!p.includes(v), `mensagem mostra o valor: ${p}`);
    }
    assert.ok(!p.includes('segredo123'), `mensagem mostra a senha: ${p}`);
  }
};

test('ambiente correto não tem problema', () => {
  assert.deepEqual(problemasDoAmbiente(certo()), []);
  assert.doesNotThrow(() => exigirAmbienteDaRegua(certo()));
});

test('banco personalizador é recusado e a mensagem cita a variável', () => {
  const env = { ...certo(), DATABASE_URL: URL_BANCO.replace('/personalizador_regua', '/personalizador') };
  const p = problemasDoAmbiente(env);
  assert.equal(p.length, 1);
  assert.match(p[0], /DATABASE_URL\b/);
  semValores(p, env);
});

test('host fora da máquina é recusado', () => {
  const env = { ...certo(), MOTOR_DATABASE_URL: URL_BANCO.replace('127.0.0.1', '10.0.0.5') };
  const p = problemasDoAmbiente(env);
  assert.equal(p.length, 1);
  assert.match(p[0], /MOTOR_DATABASE_URL/);
  assert.ok(!p[0].includes('10.0.0.5'));
  semValores(p, env);
});

test('porta do banco diferente de 5452 é recusada', () => {
  const env = { ...certo(), DATABASE_URL_DONO: URL_BANCO.replace(':5452', ':5432') };
  assert.equal(problemasDoAmbiente(env).length, 1);
});

test('NODE_ENV=production é recusado', () => {
  const p = problemasDoAmbiente({ ...certo(), NODE_ENV: 'production' });
  assert.equal(p.length, 1);
  assert.match(p[0], /NODE_ENV/);
});

test('API_PORTA, MOTOR_URL, MODO_DEMONSTRACAO e GATEWAY_URL errados são recusados', () => {
  assert.match(problemasDoAmbiente({ ...certo(), API_PORTA: '3101' })[0], /API_PORTA/);
  assert.match(problemasDoAmbiente({ ...certo(), MOTOR_URL: 'http://127.0.0.1:8100' })[0], /MOTOR_URL/);
  assert.match(problemasDoAmbiente({ ...certo(), MODO_DEMONSTRACAO: 'false' })[0], /MODO_DEMONSTRACAO/);
  assert.match(problemasDoAmbiente({ ...certo(), GATEWAY_URL: 'https://agents.exemplo.com/internal/acoes' })[0], /GATEWAY_URL/);
});

test('variável faltando é problema', () => {
  const env = certo();
  delete env.DATABASE_URL;
  assert.match(problemasDoAmbiente(env)[0], /DATABASE_URL/);
});

test('URL inválida é problema sem mostrar o valor', () => {
  const env = { ...certo(), DATABASE_URL: 'nao-e-url segredo123' };
  const p = problemasDoAmbiente(env);
  assert.equal(p.length, 1);
  assert.ok(!p[0].includes('segredo123'));
});

test('exceção do ambiente comum: aceita banco e portas padrão em demonstração e recusa modo real', () => {
  const env = {
    ...certo(),
    REGUA_AMBIENTE_COMUM: '1',
    DATABASE_URL: URL_BANCO.replace('/personalizador_regua', '/personalizador'),
    DATABASE_URL_DONO: URL_BANCO.replace('/personalizador_regua', '/personalizador'),
    MOTOR_DATABASE_URL: URL_BANCO.replace('/personalizador_regua', '/personalizador'),
    API_PORTA: '3101',
    MOTOR_URL: 'http://127.0.0.1:8100',
    GATEWAY_URL: 'http://127.0.0.1:3101/internal/acoes',
  };
  assert.deepEqual(problemasDoAmbiente(env), []);
  assert.deepEqual(problemasDoAmbiente(env, { modo: 'demonstracao' }), []);
  const real = problemasDoAmbiente(env, { modo: 'real' });
  assert.equal(real.length, 1);
  assert.match(real[0], /REGUA_AMBIENTE_COMUM/);
});

test('exceção do ambiente comum continua exigindo host local e NODE_ENV fora de produção', () => {
  const env = { ...certo(), REGUA_AMBIENTE_COMUM: '1', DATABASE_URL: URL_BANCO.replace('127.0.0.1', '10.0.0.5'), NODE_ENV: 'production' };
  assert.equal(problemasDoAmbiente(env).length, 2);
});

test('exigirAmbienteDaRegua lança com a lista', () => {
  assert.throws(() => exigirAmbienteDaRegua({ ...certo(), NODE_ENV: 'production', API_PORTA: '1' }), (e) => /NODE_ENV/.test(e.message) && /API_PORTA/.test(e.message));
});
