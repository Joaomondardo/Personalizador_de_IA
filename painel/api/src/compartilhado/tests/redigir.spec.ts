import { describe, expect, it } from 'vitest';
import { redigir, redigirTexto } from '../domain/redigir';

describe('redigir', () => {
  it('remove valores de chaves sensíveis e preserva o resto', () => {
    const saida = redigir({
      email: 'a@exemplo.test',
      senha: 'segredo123',
      token: 'abc',
      credencialCifrada: 'v1:aaa:bbb:ccc',
      prompt: 'Você é um agente...',
      mensagem: 'oi, meu CPF é 123',
      aninhado: { apiKey: 'sk-1234567890abcdefghij', ok: true, tetoTokens: 4000, lista: [{ authorization: 'Bearer x' }] },
    });
    expect(saida).toEqual({
      email: 'a@exemplo.test',
      senha: '[REDIGIDO]',
      token: '[REDIGIDO]',
      credencialCifrada: '[REDIGIDO]',
      prompt: '[REDIGIDO]',
      mensagem: '[REDIGIDO]',
      aninhado: { apiKey: '[REDIGIDO]', ok: true, tetoTokens: 4000, lista: [{ authorization: '[REDIGIDO]' }] },
    });
  });

  it('não altera o objeto original', () => {
    const original = { senha: 'x', nome: 'Ana' };
    redigir(original);
    expect(original.senha).toBe('x');
  });

  it('mascara padrões de segredo dentro de texto livre', () => {
    const texto = redigirTexto('falhou com Bearer abc.def-123 e v1:AAAA:BBBB:CCCC e sk-abcdefghijklmnopqrstu');
    expect(texto).not.toContain('abc.def-123');
    expect(texto).not.toContain('v1:AAAA');
    expect(texto).not.toContain('sk-abcdefghij');
  });

  it('lida com ciclos, datas e profundidade', () => {
    const ciclico: Record<string, unknown> = { nome: 'a' };
    ciclico.self = ciclico;
    expect(redigir(ciclico).self).toBe('[CIRCULAR]');
    expect(redigir({ quando: new Date('2026-12-10T00:00:00Z') }).quando).toBe('2026-12-10T00:00:00.000Z');
    let fundo: Record<string, unknown> = { x: 1 };
    for (let i = 0; i < 12; i++) fundo = { n: fundo };
    expect(JSON.stringify(redigir(fundo))).toContain('[PROFUNDO]');
  });
});
