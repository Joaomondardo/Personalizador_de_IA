import { describe, expect, it } from 'vitest';
import { descreverErro } from '../domain/descrever-erro';
import { ehRotaInterna, normalizarCaminho } from '../http/caminho';

describe('normalizarCaminho', () => {
  it.each([
    ['/INTERNAL/x', '/internal/x'],
    ['//internal/x', '/internal/x'],
    ['/internal%2Fx', '/internal/x'],
    ['/internal%252Fx', '/internal/x'],
    ['/a/../internal/x?q=1#f', '/internal/x'],
    ['/%69nternal/x', '/internal/x'],
    ['\\internal\\x', '/internal/x'],
    ['/internal/x/', '/internal/x'],
    ['/%E0%A4%A', '/%e0%a4%a'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(normalizarCaminho(entrada)).toBe(esperado);
  });

  it('ehRotaInterna reconhece só o prefixo /internal (não /internalx)', () => {
    expect(ehRotaInterna({ originalUrl: '/Internal/acoes', url: '/x' })).toBe(true);
    expect(ehRotaInterna({ originalUrl: '/internal', url: '/x' })).toBe(true);
    expect(ehRotaInterna({ originalUrl: '/internalx', url: '/x' })).toBe(false);
  });
});

describe('descreverErro', () => {
  it('não vaza e-mail, literais nem a mensagem do Prisma; mantém nome e código', () => {
    const prisma = Object.assign(new Error("Invalid `prisma.users.findFirst()` invocation: where email: 'ana@exemplo.com'"), { code: 'P2010' });
    prisma.name = 'PrismaClientKnownRequestError';
    const d = descreverErro(prisma);
    expect(d).toMatchObject({ nome: 'PrismaClientKnownRequestError', codigo: 'P2010' });
    expect(JSON.stringify(d)).not.toContain('ana@exemplo.com');
    const outro = descreverErro(new Error("falhou para ana@exemplo.com com 'segredo-x' " + 'z'.repeat(500)));
    expect(outro.mensagem).not.toContain('ana@exemplo.com');
    expect(outro.mensagem).not.toContain('segredo-x');
    expect(outro.mensagem.length).toBeLessThanOrEqual(200);
    expect(outro.pilha.every((l) => l.startsWith('at '))).toBe(true);
  });
});

describe('GuardaOrigem (SEC-10)', () => {
  const ec = (origin: string) =>
    ({ switchToHttp: () => ({ getRequest: () => ({ method: 'POST', originalUrl: '/x', url: '/x', header: () => origin }) }) }) as never;
  // As origens locais dependem de WEB_URL ser loopback, não de NODE_ENV.
  const ambiente = (WEB_URL: string) => ({ NODE_ENV: 'development', WEB_URL, WEB_PORTA: 3100 }) as never;

  it('painel público: só a origem de WEB_URL; painel local: localhost também', async () => {
    const { GuardaOrigem } = await import('../http/guarda-origem');
    const prod = new GuardaOrigem(ambiente('https://painel.exemplo.com.br'));
    expect(prod.canActivate(ec('https://painel.exemplo.com.br'))).toBe(true);
    expect(() => prod.canActivate(ec('http://localhost:3100'))).toThrow();
    expect(() => prod.canActivate(ec('http://127.0.0.1:3100'))).toThrow();
    const dev = new GuardaOrigem(ambiente('http://localhost:3100'));
    expect(dev.canActivate(ec('http://localhost:3100'))).toBe(true);
    expect(() => dev.canActivate(ec('http://evil.test'))).toThrow();
  });
});
