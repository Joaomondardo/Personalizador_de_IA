import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ambiente } from '../../../compartilhado/infrastructure/ambiente';
import { ColetaNumeros } from '../infrastructure/jobs/coleta-numeros';

const MINUTO = 60_000;
function montar(o: { ambiente?: Partial<Ambiente>; empresas?: string[]; config?: unknown; coletar?: (id: string) => Promise<unknown> } = {}) {
  const repo = { lerConfiguracao: vi.fn(async () => o.config ?? null), empresasParaColetar: vi.fn(async () => o.empresas ?? ['t1', 't2']) };
  const coletar = { executar: vi.fn(o.coletar ?? (async () => null)) };
  const ambiente = { WORKER_ATIVO: true, COLETA_NUMEROS_ATIVA: true, MODO_DEMONSTRACAO: false, ...o.ambiente } as Ambiente;
  return { job: new ColetaNumeros(coletar as never, repo as never, ambiente), repo, coletar };
}
const assentar = () => vi.advanceTimersByTimeAsync(0);

describe('job da coleta dos números', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-21T17:00:00Z') });
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.useRealTimers());

  it.each([{ COLETA_NUMEROS_ATIVA: false }, { WORKER_ATIVO: false }])('desligada (%o): não consulta nada', async (ambiente) => {
    const { job, repo } = montar({ ambiente });
    job.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(10 * MINUTO);
    expect(repo.empresasParaColetar).not.toHaveBeenCalled();
  });

  it('pede só quem está há um intervalo sem coleta; fora da demonstração exige o token', async () => {
    const { job, repo, coletar } = montar({ config: { intervaloColetaMinutos: 20 } });
    job.onApplicationBootstrap();
    await assentar();
    expect(repo.empresasParaColetar).toHaveBeenCalledWith({ exigirToken: true, antesDe: new Date('2026-12-21T16:40:00Z') });
    expect(coletar.executar.mock.calls.map((c) => c[0])).toEqual(['t1', 't2']);
    const demo = montar({ ambiente: { MODO_DEMONSTRACAO: true } });
    demo.job.onApplicationBootstrap();
    await assentar();
    expect(demo.repo.empresasParaColetar).toHaveBeenCalledWith(expect.objectContaining({ exigirToken: false }));
    job.beforeApplicationShutdown();
    demo.job.beforeApplicationShutdown();
  });

  it('falha de uma empresa não impede a outra nem derruba a API; a volta seguinte tenta de novo', async () => {
    const { job, coletar } = montar({ coletar: async (id) => { if (id === 't1') throw new Error('x'); } });
    job.onApplicationBootstrap();
    await assentar();
    expect(coletar.executar).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(MINUTO);
    expect(coletar.executar).toHaveBeenCalledTimes(4);
    job.beforeApplicationShutdown();
  });

  it('volta lenta não se sobrepõe à seguinte, e o desligamento para entre empresas', async () => {
    let soltar!: () => void;
    const { job, repo, coletar } = montar({ coletar: () => new Promise<void>((r) => { soltar = r; }) });
    job.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(5 * MINUTO);
    expect(repo.empresasParaColetar).toHaveBeenCalledTimes(1);
    job.beforeApplicationShutdown();
    soltar();
    await assentar();
    expect(coletar.executar).toHaveBeenCalledTimes(1);
  });
});
