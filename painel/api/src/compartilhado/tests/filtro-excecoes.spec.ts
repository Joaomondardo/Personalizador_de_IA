import { HttpException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { describe, expect, it } from 'vitest';
import { FiltroExcecoes } from '../http/filtro-excecoes';

function executar(erro: unknown, cabecalhos: Record<string, string> = {}) {
  const h: Record<string, string> = { ...cabecalhos };
  let status = 0;
  let corpo: unknown;
  const res = {
    getHeader: (n: string) => h[n],
    getHeaders: () => h,
    setHeader: (n: string, v: string) => void (h[n] = v),
    status: (s: number) => {
      status = s;
      return res;
    },
    json: (c: unknown) => void (corpo = c),
  };
  const host = { switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ method: 'GET', route: { path: '/x' } }) }) };
  new FiltroExcecoes().catch(erro, host as never);
  return { h, status, corpo };
}

describe('FiltroExcecoes: Retry-After no 429', () => {
  const corpo429 = { codigo: 'MUITAS_REQUISICOES', mensagem: 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.' };

  it('usa o maior Retry-After-<balde> do guard e mantém o corpo', () => {
    const r = executar(new ThrottlerException(), { 'Retry-After-padrao': '12', 'Retry-After-publico': '41' });
    expect(r.status).toBe(429);
    expect(r.h['Retry-After']).toBe('41');
    expect(r.corpo).toEqual(corpo429);
  });

  it('sem informação do guard, cai no ttl do balde (60 s)', () => {
    expect(executar(new ThrottlerException()).h['Retry-After']).toBe('60');
  });

  it('não sobrescreve um Retry-After já definido', () => {
    expect(executar(new ThrottlerException(), { 'Retry-After': '7' }).h['Retry-After']).toBe('7');
  });

  it('outros status não ganham Retry-After', () => {
    const r = executar(new HttpException('x', 403), { 'Retry-After-padrao': '5' });
    expect(r.h['Retry-After']).toBeUndefined();
  });
});
