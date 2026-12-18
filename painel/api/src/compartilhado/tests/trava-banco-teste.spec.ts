import { describe, expect, it } from 'vitest';
import { exigirBancoDeTesteLocal, problemasDaTravaDeBanco } from './trava-banco-teste';

const SENHA = 'senha-ficticia-xyz';
const url = (host: string, porta: string) => `postgresql://usuario_ficticio:${SENHA}@${host}:${porta}/banco`;
const local = {
  DATABASE_URL: url('127.0.0.1', '5452'),
  DATABASE_URL_DONO: url('localhost', '5452'),
  MOTOR_DATABASE_URL: url('[::1]', '5452'),
};

describe('SEC-5: trava dos testes com banco', () => {
  it('sem URL de banco não interfere (testes unitários)', () => {
    expect(problemasDaTravaDeBanco({})).toEqual([]);
    expect(problemasDaTravaDeBanco({ DATABASE_URL: '  ' })).toEqual([]);
    expect(() => exigirBancoDeTesteLocal({ NODE_ENV: 'production' })).not.toThrow();
  });

  it('aceita as três URLs locais na porta 5452', () => {
    expect(problemasDaTravaDeBanco(local)).toEqual([]);
  });

  it.each(['DATABASE_URL', 'DATABASE_URL_DONO', 'MOTOR_DATABASE_URL'])('recusa host remoto em %s', (nome) => {
    const p = problemasDaTravaDeBanco({ ...local, [nome]: url('db.exemplo.com', '5452') });
    expect(p).toHaveLength(1);
    expect(p[0]).toContain(nome);
  });

  it('recusa host que só parece local', () => {
    expect(problemasDaTravaDeBanco({ ...local, DATABASE_URL: url('localhost.exemplo.com', '5452') })).toHaveLength(1);
    expect(problemasDaTravaDeBanco({ ...local, DATABASE_URL: url('10.0.0.5', '5452') })).toHaveLength(1);
    expect(problemasDaTravaDeBanco({ ...local, DATABASE_URL: 'postgresql://u:p@127.0.0.1.exemplo.com:5452/b' })).toHaveLength(1);
  });

  it('recusa porta diferente de 5452, salvo liberada por variável', () => {
    const outra = { ...local, DATABASE_URL: url('127.0.0.1', '5432') };
    expect(problemasDaTravaDeBanco(outra)).toHaveLength(1);
    expect(problemasDaTravaDeBanco({ ...outra, TESTE_BANCO_PORTAS_PERMITIDAS: '5432' })).toEqual([]);
    expect(problemasDaTravaDeBanco({ ...outra, TESTE_BANCO_PORTAS_PERMITIDAS: '5433, 5434' })).toHaveLength(1);
    expect(problemasDaTravaDeBanco({ ...local, DATABASE_URL: 'postgresql://u:p@localhost/b' })).toHaveLength(1); // porta omitida = 5432
  });

  it('recusa NODE_ENV=production mesmo com banco local', () => {
    expect(problemasDaTravaDeBanco({ ...local, NODE_ENV: 'production' })).toHaveLength(1);
  });

  it('recusa valor que não é URL postgres', () => {
    expect(problemasDaTravaDeBanco({ ...local, DATABASE_URL: 'isto-nao-e-url' })).toHaveLength(1);
    expect(problemasDaTravaDeBanco({ ...local, DATABASE_URL: 'http://127.0.0.1:5452/b' })).toHaveLength(1);
  });

  it('a mensagem de erro nunca traz URL, host, usuário nem senha', () => {
    let mensagem = '';
    try {
      exigirBancoDeTesteLocal({ DATABASE_URL: url('db.segredo.exemplo.com', '6543'), NODE_ENV: 'production' });
    } catch (e) {
      mensagem = (e as Error).message;
    }
    expect(mensagem).toContain('TRAVA DE TESTE');
    expect(mensagem).toContain('DATABASE_URL');
    for (const proibido of [SENHA, 'usuario_ficticio', 'segredo.exemplo', '6543', 'postgresql://']) expect(mensagem).not.toContain(proibido);
  });
});
