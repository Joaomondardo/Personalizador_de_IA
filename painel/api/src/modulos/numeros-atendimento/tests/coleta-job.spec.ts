import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContextoAcesso } from '../../../compartilhado/domain/contexto-acesso';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { drenarTudo, limparDrenagens } from '../../../compartilhado/infrastructure/encerramento';
import type { ColetarNumerosUseCase } from '../application/use-cases/coletar-numeros.use-case';
import { ColetaNumeros } from '../infrastructure/jobs/coleta-numeros';

Logger.overrideLogger(false);

function montar(ambiente: Partial<Ambiente>, executar: (ctx: ContextoAcesso, sinal: AbortSignal) => Promise<unknown> = async () => 'coletou', empresas = ['a', 'b']) {
  const espiao = vi.fn(executar);
  const empresasCom = vi.fn(async (_ctx: ContextoAcesso, _chave: string) => empresas);
  const job = new ColetaNumeros({ executar: espiao } as unknown as ColetarNumerosUseCase, { empresasCom }, { WORKER_ATIVO: true, COLETA_NUMEROS_ATIVA: true, ...ambiente } as Ambiente);
  job.onApplicationBootstrap();
  return { espiao, empresasCom };
}

describe('job da coleta dos números', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(async () => { await drenarTudo(); limparDrenagens(); vi.useRealTimers(); });

  it.each([{ COLETA_NUMEROS_ATIVA: false }, { WORKER_ATIVO: false }])('desligada (%o): não consulta nem o banco', async (ambiente) => {
    const { empresasCom } = montar(ambiente);
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(empresasCom).not.toHaveBeenCalled();
  });

  it('de minuto em minuto passa pelas empresas com a habilidade, cada uma no próprio contexto', async () => {
    const { espiao, empresasCom } = montar({});
    await vi.advanceTimersByTimeAsync(60_000);
    expect(empresasCom.mock.calls[0]![1]).toBe('ler_numeros_atendimento');
    expect(espiao.mock.calls.map(([ctx]) => [ctx.tenantId, ctx.escopo])).toEqual([['a', 'tenant'], ['b', 'tenant']]);
  });

  it('erro numa empresa não impede a outra nem derruba o job', async () => {
    const { espiao } = montar({}, async (ctx) => { if (ctx.tenantId === 'a') throw new Error('banco'); });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(espiao.mock.calls.map(([ctx]) => ctx.tenantId)).toEqual(['a', 'b', 'a', 'b']);
  });

  it('uma volta lenta não se sobrepõe à seguinte; no desligamento, a em curso recebe o aviso e é esperada', async () => {
    const { espiao } = montar({}, (_ctx, sinal) => new Promise((r) => { sinal.addEventListener('abort', () => r('interrompida')); }));
    await vi.advanceTimersByTimeAsync(300_000);
    expect(espiao).toHaveBeenCalledTimes(1);
    await drenarTudo();
    expect(espiao).toHaveBeenCalledTimes(1); // a segunda empresa nem começa
    await vi.advanceTimersByTimeAsync(300_000);
    expect(espiao).toHaveBeenCalledTimes(1);
  });
});
