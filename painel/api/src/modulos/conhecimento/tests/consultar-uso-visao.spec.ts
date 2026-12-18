import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import { ErroValidacao } from '../../../compartilhado/domain/erros';
import type { ConhecimentoRepositorio } from '../application/ports/conhecimento-repositorio.port';
import { ConsultarUsoVisaoUseCase } from '../application/use-cases/consultar-uso-visao.use-case';

const ctx = ContextoAcesso.deUsuario({ usuarioId: randomUUID(), usuarioNome: 'G', tenantId: randomUUID(), papel: 'CLIENTE_GESTOR', requestId: 'r' });
const RESUMO = { arquivos: 3, tokensEntrada: 1200, tokensSaida: 340 };

function montar() {
  const chamadas: Array<{ ctx: ContextoAcesso; de: Date; ate: Date }> = [];
  const repo = { resumirUsoVisao: async (c: ContextoAcesso, de: Date, ate: Date) => { chamadas.push({ ctx: c, de, ate }); return RESUMO; } };
  return { uc: new ConsultarUsoVisaoUseCase(repo as unknown as ConhecimentoRepositorio), chamadas };
}

async function validacao(p: Promise<unknown>): Promise<ErroValidacao> {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(ErroValidacao);
  return e as ErroValidacao;
}

describe('ConsultarUsoVisaoUseCase', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-03-10 01:00Z = 2026-03-09 22:00 em Brasília: "hoje" é dia 9, não 10.
    vi.setSystemTime(new Date('2026-03-10T01:00:00.000Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('sem filtro: janela padrão de 30 dias terminando hoje (Brasília) e devolve o resumo com de/ate', async () => {
    const { uc, chamadas } = montar();
    const r = await uc.executar(ctx, {});
    expect(r).toEqual({ de: '2026-02-08', ate: '2026-03-09', ...RESUMO });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]!.ctx).toBe(ctx);
  });

  it('intervalo é [de 03:00Z, ate+1 dia 03:00Z) em UTC', async () => {
    const { uc, chamadas } = montar();
    const r = await uc.executar(ctx, { de: '2026-01-01', ate: '2026-01-31' });
    expect(r).toMatchObject({ de: '2026-01-01', ate: '2026-01-31' });
    expect(chamadas[0]!.de.toISOString()).toBe('2026-01-01T03:00:00.000Z');
    expect(chamadas[0]!.ate.toISOString()).toBe('2026-02-01T03:00:00.000Z');
  });

  it('virada de mês e de ano no fim do intervalo', async () => {
    const { uc, chamadas } = montar();
    await uc.executar(ctx, { de: '2025-12-31', ate: '2025-12-31' });
    expect(chamadas[0]!.de.toISOString()).toBe('2025-12-31T03:00:00.000Z');
    expect(chamadas[0]!.ate.toISOString()).toBe('2026-01-01T03:00:00.000Z');
  });

  it('só `ate`: de = ate - 29 dias; só `de`: ate = hoje', async () => {
    const { uc } = montar();
    expect(await uc.executar(ctx, { ate: '2026-03-01' })).toMatchObject({ de: '2026-01-31', ate: '2026-03-01' });
    expect(await uc.executar(ctx, { de: '2026-03-01' })).toMatchObject({ de: '2026-03-01', ate: '2026-03-09' });
  });

  it('dia único (de = ate) é válido', async () => {
    const { uc, chamadas } = montar();
    await uc.executar(ctx, { de: '2026-03-05', ate: '2026-03-05' });
    expect(chamadas[0]!.ate.getTime() - chamadas[0]!.de.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it.each([
    ['formato errado', { de: '01/02/2026', ate: '2026-02-10' }],
    ['ate com formato errado', { de: '2026-02-01', ate: '2026-2-10' }],
    ['texto', { de: 'ontem' }],
    ['mês 13', { de: '2026-13-01', ate: '2026-12-31' }],
    ['vazio', { de: '' }],
    ['com hora', { de: '2026-02-01T00:00:00Z', ate: '2026-02-10' }],
  ])('data inválida (%s) dá ErroValidacao e não consulta o repositório', async (_n, filtro) => {
    const { uc, chamadas } = montar();
    await validacao(uc.executar(ctx, filtro));
    expect(chamadas).toHaveLength(0);
  });

  it('de > ate dá ErroValidacao', async () => {
    const { uc, chamadas } = montar();
    const e = await validacao(uc.executar(ctx, { de: '2026-02-10', ate: '2026-02-09' }));
    expect(JSON.stringify(e)).toContain('depois da final');
    expect(chamadas).toHaveLength(0);
  });

  it('janela de 92 dias passa; 93 dias dá ErroValidacao', async () => {
    const { uc, chamadas } = montar();
    await uc.executar(ctx, { de: '2026-01-01', ate: '2026-04-02' }); // 31+28+31+2 = 92 dias
    expect(chamadas).toHaveLength(1);
    await validacao(uc.executar(ctx, { de: '2026-01-01', ate: '2026-04-03' })); // 93 dias
    expect(chamadas).toHaveLength(1);
  });

  it('ctx sem tenant lança antes de consultar', async () => {
    const { uc, chamadas } = montar();
    await expect(uc.executar(ContextoAcesso.sistema(), {})).rejects.toThrow(/tenantId/);
    expect(chamadas).toHaveLength(0);
  });
});
