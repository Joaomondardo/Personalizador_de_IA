import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EstrategiaAcaoFactory } from '../application/estrategias/estrategia-acao';
import { RECUSA_SEM_ACESSO } from '../domain/atividade-agentes';
import { ctxSistema, montar, pedido, snapshotBase, tenantId } from './fakes';

const CHAVE = 'ler_numeros_atendimento' as const;
const NUMEROS = { situacao: 'ok', marca: 'números' };

function preparar(o: { respostas?: Record<string, unknown>; habilidades?: string[]; modo?: 'producao' | 'teste'; demo?: boolean; ler?: () => Promise<unknown> } = {}) {
  const modo = o.modo ?? 'producao';
  const snapshot = snapshotBase({ modo, habilidades: o.habilidades ?? [CHAVE], respostas: { 'quem-pode': '(48) 99999-0000', ...o.respostas } });
  const api = { ler: vi.fn(o.ler ?? (async () => NUMEROS)) };
  const m = montar({ snapshot, demo: o.demo, estrategias: new EstrategiaAcaoFactory(undefined, api as never) });
  m.consultaTeste.registrar({ obter: async () => snapshot });
  const ler = (parametros: Record<string, string> = {}, extra = {}) => m.uc.executar(ctxSistema, pedido({ acao: CHAVE, parametros, modo, ...extra }));
  return { ...m, api, ler, pedidoFeito: () => (api.ler.mock.calls as unknown[][])[0]![1] as Record<string, any> };
}
beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-21T17:30:00Z'), toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('acesso por telefone (GA-1), o mesmo da leitura dos agentes', () => {
  it('telefone da lista recebe os números da própria empresa, sem credencial do canal', async () => {
    const p = preparar();
    expect(await p.ler()).toMatchObject({ sucesso: true, dados: NUMEROS });
    expect((p.api.ler.mock.calls as unknown[][])[0]![0]).toMatchObject({ tenantId });
    expect(p.canais.obterCredenciais).not.toHaveBeenCalled();
  });
  it.each([['fora da lista', '+5548911112222', undefined], ['sem telefone', null, undefined], ['lista vazia', '+5548999990000', '']])('%s: só a recusa aprovada, e nada é lido', async (_n, telefone, quemPode) => {
    const p = preparar(quemPode === undefined ? {} : { respostas: { 'quem-pode': quemPode } });
    p.atendimento.telefoneDoContatoEmAtendimento.mockResolvedValue(telefone);
    expect((await p.ler()).dados).toEqual({ situacao: 'sem_acesso', resposta: RECUSA_SEM_ACESSO });
    expect(p.api.ler).not.toHaveBeenCalled();
  });
  it('painel Testar: o usuário logado vê os números', async () => {
    const p = preparar({ modo: 'teste', respostas: { 'quem-pode': '' } });
    expect((await p.ler()).dados).toEqual(NUMEROS);
  });
  it('sem a habilidade na versão, ou com parâmetro desconhecido, recusa', async () => {
    expect(await preparar({ habilidades: ['ler_atividade_agentes'] }).ler()).toMatchObject({ sucesso: false, dados: null });
    const p = preparar();
    for (const extra of [{ telefone: '48999990000' }, { equipe: 'Vendas' }, { tenant_id: randomUUID() }]) expect(await p.ler(extra as unknown as Record<string, string>)).toMatchObject({ sucesso: false });
    expect(p.api.ler).not.toHaveBeenCalled();
  });
  it('nem a resposta nem o histórico guardam telefone', async () => {
    const p = preparar();
    expect(JSON.stringify([await p.ler(), p.registros])).not.toMatch(/99999|9999-?0000/);
  });
});

describe('pedido', () => {
  it('Gestor de Atendimento (sem pergunta de período): hoje, sem comparar, sem atendentes', async () => {
    const p = preparar({ respostas: { 'equipes-acompanhadas': 'Suporte' } });
    await p.ler();
    expect(p.pedidoFeito()).toMatchObject({ periodo: { nome: 'hoje', inicio: '2026-12-21', fim: '2026-12-21', emAndamento: true }, anterior: null, equipes: 'Suporte', porAtendente: false });
  });
  it('Gestor de Relatórios: vale a resposta gravada; o que a pessoa pede na conversa vale mais', async () => {
    const respostas = { 'periodo-padrao': 'op-2', 'comparar-anterior': true, 'por-atendente': 'Sim' };
    const p = preparar({ respostas });
    await p.ler();
    expect(p.pedidoFeito()).toMatchObject({ periodo: { inicio: '2026-12-14', fim: '2026-12-20' }, anterior: { inicio: '2026-12-07', fim: '2026-12-13' }, porAtendente: true });
    const q = preparar({ respostas });
    await q.ler({ periodo: 'ontem', comparar: 'nao' });
    expect(q.pedidoFeito()).toMatchObject({ periodo: { nome: 'ontem' }, anterior: null });
  });
  it('período inválido: recusa que o modelo corrige', async () => {
    const p = preparar();
    expect(await p.ler({ periodo: 'semana que vem' })).toMatchObject({ sucesso: false, repetivel: true });
    expect(p.api.ler).not.toHaveBeenCalled();
  });
  it('falha na leitura: nunca número, e o modelo é avisado para não estimar', async () => {
    const r = await preparar({ ler: async () => { throw new Error('banco fora'); } }).ler();
    expect(r).toMatchObject({ sucesso: false, dados: null, detalheModelo: expect.stringContaining('Não estime') });
    expect(JSON.stringify(r)).not.toContain('banco fora');
  });
  it('demonstração: a resposta avisa que os números são fictícios', async () => {
    expect((await preparar({ demo: true }).ler()).dados).toEqual({ ...NUMEROS, demonstracao: true });
  });
  it('até 3 leituras por execução', async () => {
    const p = preparar();
    for (let i = 0; i < 3; i++) expect((await p.ler({}, { requestId: 'r' })).sucesso).toBe(true);
    expect((await p.ler({}, { requestId: 'r' })).sucesso).toBe(false);
  });
});
