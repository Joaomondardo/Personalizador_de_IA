import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { RetencaoRepositorio } from '../application/ports/retencao-repositorio.port';
import { ExpurgarVencidosUseCase } from '../application/use-cases/expurgar-vencidos.use-case';
import { LOTE_EXPURGO, MAX_LOTES_POR_VARREDURA, PRAZOS_PADRAO, type TabelaExpurgo } from '../domain/prazos';

Logger.overrideLogger(false);

/** Repositório fake: cada tabela tem um estoque de linhas vencidas; cada chamada apaga até `lote`. */
function montar(opcoes: { prazos?: unknown; estoque?: Partial<Record<TabelaExpurgo, number>>; falha?: TabelaExpurgo; falhaLeitura?: boolean } = {}) {
  const estoque: Record<string, number> = { ...opcoes.estoque };
  const chamadas: Array<{ tabela: TabelaExpurgo; dias: number; lote: number; escopo: string }> = [];
  const repositorio: RetencaoRepositorio = {
    lerPrazos: vi.fn(async () => {
      if (opcoes.falhaLeitura) throw new TypeError('banco fora');
      return opcoes.prazos ?? null;
    }),
    expurgar: vi.fn(async (ctx, tabela, dias, lote) => {
      chamadas.push({ tabela, dias, lote, escopo: ctx.escopo });
      if (tabela === opcoes.falha) throw new RangeError('falhou');
      const n = Math.min(estoque[tabela] ?? 0, lote);
      estoque[tabela] = (estoque[tabela] ?? 0) - n;
      return n;
    }),
  };
  return { uc: new ExpurgarVencidosUseCase(repositorio), chamadas, estoque, repositorio };
}

describe('ExpurgarVencidosUseCase', () => {
  it('varre as nove tabelas com os prazos padrão, em escopo global e lote de 5000', async () => {
    const { uc, chamadas } = montar();
    const r = await uc.executar();
    expect(r.map((t) => [t.tabela, t.dias, t.apagadas])).toEqual([
      ['execution_traces', 90, 0],
      ['test_messages', 30, 0],
      ['token_audits', 365, 0],
      ['vision_usages', 365, 0],
      ['action_logs', 365, 0],
      ['audit_logs', 365, 0],
      ['checagens_conflito', 90, 0],
      ['service_metrics_daily', 400, 0],
      ['service_metrics_collections', 30, 0],
    ]);
    expect(chamadas.every((c) => c.lote === LOTE_EXPURGO && c.escopo === 'global')).toBe(true);
  });

  it('usa os prazos do setting, normalizados', async () => {
    const { uc, chamadas } = montar({ prazos: { rastro: 15, auditoria: 0 } });
    await uc.executar();
    expect(chamadas.find((c) => c.tabela === 'execution_traces')?.dias).toBe(15);
    expect(chamadas.find((c) => c.tabela === 'audit_logs')?.dias).toBe(PRAZOS_PADRAO.auditoria);
  });

  it('repete em lotes até apagar menos que um lote', async () => {
    const { uc, chamadas } = montar({ estoque: { token_audits: LOTE_EXPURGO * 2 + 10 } });
    const r = await uc.executar();
    const consumo = r.find((t) => t.tabela === 'token_audits');
    expect(consumo).toMatchObject({ apagadas: LOTE_EXPURGO * 2 + 10, lotes: 3, restante: false });
    expect(chamadas.filter((c) => c.tabela === 'token_audits')).toHaveLength(3);
  });

  it('lote exato pede mais uma chamada (que volta 0) e para', async () => {
    const { uc } = montar({ estoque: { action_logs: LOTE_EXPURGO } });
    const r = await uc.executar();
    expect(r.find((t) => t.tabela === 'action_logs')).toMatchObject({ apagadas: LOTE_EXPURGO, lotes: 2, restante: false });
  });

  it('para no teto de lotes e marca que ainda há vencidas', async () => {
    const { uc, estoque } = montar({ estoque: { execution_traces: LOTE_EXPURGO * (MAX_LOTES_POR_VARREDURA + 3) } });
    const r = await uc.executar();
    expect(r[0]).toMatchObject({ tabela: 'execution_traces', lotes: MAX_LOTES_POR_VARREDURA, restante: true });
    expect(r[0]!.apagadas).toBe(LOTE_EXPURGO * MAX_LOTES_POR_VARREDURA);
    expect(estoque.execution_traces).toBe(LOTE_EXPURGO * 3);
  });

  it('falha numa tabela não impede as outras', async () => {
    const { uc } = montar({ falha: 'test_messages', estoque: { execution_traces: 3, audit_logs: 7 } });
    const r = await uc.executar();
    expect(r.find((t) => t.tabela === 'test_messages')).toMatchObject({ erro: 'RangeError', apagadas: 0 });
    expect(r.find((t) => t.tabela === 'execution_traces')).toMatchObject({ apagadas: 3 });
    expect(r.find((t) => t.tabela === 'audit_logs')).toMatchObject({ apagadas: 7 });
    expect(r.filter((t) => t.erro)).toHaveLength(1);
  });

  it('sem conseguir ler os prazos não apaga nada', async () => {
    const { uc, repositorio } = montar({ falhaLeitura: true, estoque: { execution_traces: 10 } });
    await expect(uc.executar()).rejects.toThrow(TypeError);
    expect(repositorio.expurgar).not.toHaveBeenCalled();
  });
});
