import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroIndisponivel } from '../../../compartilhado/domain/erros';
import type { TravaExclusiva } from '../../../compartilhado/domain/trava-exclusiva';
import { TravaMemoria } from '../../../compartilhado/infrastructure/trava-memoria';
import { chaveTravaCard, ESPERA_MAXIMA_TRAVA_CARD_MS, sobTravaDoCard } from '../application/services/trava-card-conversa';
import { DETALHE_CARD_OCUPADO } from '../application/estrategias/estrategia-acao';
import { ctxSistema, montar as montarGateway, pedido, snapshotBase } from './fakes';

Logger.overrideLogger(false);

const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

describe('chaveTravaCard', () => {
  it('é a chave do vínculo: empresa, agente, conversa e simulado; classe própria de pool', () => {
    const base = { tenantId: 't', agenteId: 'a', conversaId: 'c' };
    expect(chaveTravaCard({ ...base, simulado: false })).toBe('acao-card:t|a|c|real');
    expect(chaveTravaCard({ ...base, simulado: true })).toBe('acao-card:t|a|c|simulado');
  });
});

describe('sobTravaDoCard', () => {
  afterEach(() => vi.useRealTimers());

  it('serializa a mesma chave: o segundo espera o primeiro terminar', async () => {
    const travas = new TravaMemoria();
    const log: string[] = [];
    const tarefa = (nome: string, ms: number) => async () => {
      log.push(`ini:${nome}`);
      await dormir(ms);
      log.push(`fim:${nome}`);
      return nome;
    };
    const [a, b] = await Promise.all([sobTravaDoCard(travas, 'k', tarefa('a', 60), { intervaloMs: 10 }), sobTravaDoCard(travas, 'k', tarefa('b', 5), { intervaloMs: 10 })]);
    expect(a).toEqual({ obtida: true, valor: 'a' });
    expect(b).toEqual({ obtida: true, valor: 'b' });
    expect(log).toEqual(['ini:a', 'fim:a', 'ini:b', 'fim:b']);
  });

  it('estourou o prazo de espera: devolve obtida:false e NÃO roda a função (nem depois)', async () => {
    const travas = new TravaMemoria();
    const fn = vi.fn(async () => 'x');
    const dono = travas.tentar('k', () => dormir(150));
    const r = await sobTravaDoCard(travas, 'k', fn, { esperaMaximaMs: 40, intervaloMs: 10 });
    expect(r).toEqual({ obtida: false });
    await dono;
    await dormir(30);
    expect(fn).not.toHaveBeenCalled();
  });

  it('erro da função sobe como está e a trava é solta', async () => {
    const travas = new TravaMemoria();
    await expect(sobTravaDoCard(travas, 'k', async () => Promise.reject(new Error('boom')), { intervaloMs: 1 })).rejects.toThrow('boom');
    expect(await sobTravaDoCard(travas, 'k', async () => 'depois', { intervaloMs: 1 })).toEqual({ obtida: true, valor: 'depois' });
  });

  it('sem conexão de trava (falha ao obter): segue tentando e, passado o prazo, obtida:false sem rodar a função', async () => {
    let tentativas = 0;
    const travas = {
      tentar: async () => {
        tentativas++;
        throw new ErroIndisponivel('ocupado', 'TRAVA_INDISPONIVEL');
      },
      executar: async () => {
        throw new Error('não usado');
      },
    } as unknown as TravaExclusiva;
    const fn = vi.fn(async () => 'x');
    const r = await sobTravaDoCard(travas, 'k', fn, { esperaMaximaMs: 50, intervaloMs: 10 });
    expect(r).toEqual({ obtida: false });
    expect(tentativas).toBeGreaterThan(1);
    expect(fn).not.toHaveBeenCalled();
  });

  it('sem conexão de trava: registra UM aviso por pedido, não um por tentativa', async () => {
    const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      let tentativas = 0;
      const travas = { tentar: async () => (tentativas++, Promise.reject(new ErroIndisponivel('ocupado', 'TRAVA_INDISPONIVEL'))) } as unknown as TravaExclusiva;
      expect(await sobTravaDoCard(travas, 'k', async () => 'x', { esperaMaximaMs: 80, intervaloMs: 5 })).toEqual({ obtida: false });
      expect(tentativas).toBeGreaterThan(3);
      expect(aviso).toHaveBeenCalledTimes(1);
    } finally {
      aviso.mockRestore();
    }
  });

  it('a espera máxima padrão é de 8 s', () => {
    expect(ESPERA_MAXIMA_TRAVA_CARD_MS).toBe(8_000);
  });

  it('falha ao obter a trava e depois consegue: roda a função', async () => {
    const real = new TravaMemoria();
    let n = 0;
    const travas = {
      tentar: (chave: string, fn: () => Promise<string>) => {
        if (n++ < 2) return Promise.reject(new Error('conexão caiu'));
        return real.tentar(chave, fn);
      },
    } as unknown as TravaExclusiva;
    expect(await sobTravaDoCard(travas, 'k', async () => 'ok', { esperaMaximaMs: 500, intervaloMs: 1 })).toEqual({ obtida: true, valor: 'ok' });
  });
});

describe('criar_card_crm quando a vez não vem no prazo', () => {
  afterEach(() => vi.useRealTimers());

  it('responde "tente de novo" sem chamar o canal, sem gravar action_logs e sem gastar a tentativa (repetivel)', async () => {
    vi.useFakeTimers();
    const travaOcupada = { executar: (_k: string, fn: () => Promise<unknown>) => fn(), tentar: async () => ({ obtida: false }) } as unknown as TravaExclusiva;
    const m = montarGateway({ trava: travaOcupada, snapshot: snapshotBase({ habilidades: ['criar_card_crm'], configAcoes: { criar_card_crm: { painel: { id: 'p', nome: 'P' }, etapas: [{ chave: 'novo', id: 'e1', nome: 'Novo' }] } } }) });
    const execucao = m.uc.executar(ctxSistema, pedido({ acao: 'criar_card_crm', parametros: { titulo: 'Lead', etapa_id: 'e1' } }));
    await vi.advanceTimersByTimeAsync(10_000);
    const r = await execucao;
    expect(r).toMatchObject({ sucesso: false, detalhe: DETALHE_CARD_OCUPADO, repetivel: true });
    expect(m.registros).toHaveLength(0);
    expect(m.vinculos.linhas.size).toBe(0);
  });
});
