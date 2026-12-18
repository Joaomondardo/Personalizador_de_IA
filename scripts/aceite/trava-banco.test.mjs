import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exigirBancoDeTesteLocal, problemasDaTrava } from './trava-banco.mjs';

const SENHA = 'senha-ficticia-xyz';
const url = (host, porta) => `postgresql://usuario_ficticio:${SENHA}@${host}:${porta}/banco`;
const local = { DATABASE_URL_DONO: url('127.0.0.1', '5452'), DATABASE_URL: url('localhost', '5452') };

describe('SEC-5: trava dos aceites com banco', () => {
  it('sem URL não interfere; URLs locais na 5452 passam', () => {
    assert.deepEqual(problemasDaTrava({ NODE_ENV: 'production' }), []);
    assert.deepEqual(problemasDaTrava(local), []);
  });
  it('recusa host remoto, host parecido, porta fora do padrão e produção', () => {
    assert.equal(problemasDaTrava({ ...local, DATABASE_URL_DONO: url('db.exemplo.com', '5452') }).length, 1);
    assert.equal(problemasDaTrava({ ...local, DATABASE_URL_DONO: url('localhost.exemplo.com', '5452') }).length, 1);
    assert.equal(problemasDaTrava({ ...local, DATABASE_URL_DONO: url('127.0.0.1', '5432') }).length, 1);
    // 5442 é o banco do projeto antigo: nunca é alvo dos testes da v2.
    assert.equal(problemasDaTrava({ ...local, DATABASE_URL_DONO: url('127.0.0.1', '5442') }).length, 1);
    assert.deepEqual(problemasDaTrava({ ...local, DATABASE_URL_DONO: url('127.0.0.1', '5432'), TESTE_BANCO_PORTAS_PERMITIDAS: '5432' }), []);
    assert.equal(problemasDaTrava({ ...local, NODE_ENV: 'production' }).length, 1);
    assert.equal(problemasDaTrava({ ...local, DATABASE_URL: 'isto-nao-e-url' }).length, 1);
  });
  it('a mensagem nunca traz URL, usuário nem senha', () => {
    assert.throws(
      () => exigirBancoDeTesteLocal({ DATABASE_URL_DONO: url('db.segredo.exemplo.com', '6543') }),
      (e) => e.message.includes('TRAVA DE TESTE') && ![SENHA, 'usuario_ficticio', 'segredo.exemplo', '6543', 'postgresql://'].some((p) => e.message.includes(p)),
    );
  });
});
