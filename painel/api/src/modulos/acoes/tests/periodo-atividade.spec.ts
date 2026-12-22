import { describe, expect, it } from 'vitest';
import { escolhidosDaResposta as agentesDaResposta } from '../../../compartilhado/domain/escolha-da-resposta';
import { compararDaResposta, periodoDaResposta, primeiroDiaGuardado, resolverPeriodo } from '../domain/services/periodo-atividade';

const FUSO = 'America/Sao_Paulo';
// Segunda, 21/12/2026, 14:30 em São Paulo (UTC-3).
const AGORA = new Date('2026-12-21T17:30:00Z');
const resolver = (p: Parameters<typeof resolverPeriodo>[0], agora = AGORA) => {
  const r = resolverPeriodo(p, agora, FUSO);
  if (!r.ok) throw new Error(r.detalhe);
  return r;
};

describe('resolverPeriodo', () => {
  it('ontem é o dia inteiro no fuso da empresa; o anterior é a véspera', () => {
    const { atual, anterior } = resolver({ periodo: 'ontem' });
    expect(atual).toMatchObject({ nome: 'ontem', inicio: '2026-12-20', fim: '2026-12-20', emAndamento: false });
    expect(atual.de.toISOString()).toBe('2026-12-20T03:00:00.000Z');
    expect(atual.ate.toISOString()).toBe('2026-12-21T03:00:00.000Z');
    expect(anterior).toMatchObject({ inicio: '2026-12-19', fim: '2026-12-19', emAndamento: false });
    expect(anterior.ate.toISOString()).toBe(atual.de.toISOString());
  });

  it('os últimos 7 dias são os 7 dias completos antes de hoje', () => {
    const { atual, anterior } = resolver({ periodo: 'ultimos_7_dias' });
    expect(atual).toMatchObject({ inicio: '2026-12-14', fim: '2026-12-20', emAndamento: false });
    expect(anterior).toMatchObject({ inicio: '2026-12-07', fim: '2026-12-13' });
  });

  it('o mês atual vai até agora e se compara com o mesmo trecho do mês anterior', () => {
    const { atual, anterior } = resolver({ periodo: 'mes_atual' });
    expect(atual).toMatchObject({ inicio: '2026-12-01', fim: '2026-12-21', emAndamento: true });
    expect(atual.ate.toISOString()).toBe(AGORA.toISOString());
    expect(anterior).toMatchObject({ inicio: '2026-11-01', fim: '2026-11-21' });
    expect(anterior.ate.toISOString()).toBe('2026-11-21T17:30:00.000Z');
  });

  it('mês anterior mais curto não passa do fim dele', () => {
    const { anterior } = resolver({ periodo: 'mes_atual' }, new Date('2026-03-31T15:00:00Z'));
    expect(anterior).toMatchObject({ inicio: '2026-02-01', fim: '2026-02-28' });
  });

  it('hoje se compara com ontem até a mesma hora', () => {
    const { atual, anterior } = resolver({ periodo: 'hoje' });
    expect(atual).toMatchObject({ inicio: '2026-12-21', fim: '2026-12-21', emAndamento: true });
    expect(anterior.ate.toISOString()).toBe('2026-12-20T17:30:00.000Z');
  });

  it('perto da meia-noite vale o dia da empresa, não o de UTC', () => {
    expect(resolver({ periodo: 'ontem' }, new Date('2026-12-21T01:00:00Z')).atual).toMatchObject({ inicio: '2026-12-19' });
  });

  it('datas próprias incluem o último dia; o fim no futuro para em agora', () => {
    expect(resolver({ inicio: '2026-12-01', fim: '2026-12-10' }).atual).toMatchObject({ nome: 'personalizado', inicio: '2026-12-01', fim: '2026-12-10', emAndamento: false });
    expect(resolver({ inicio: '2026-12-01', fim: '2026-12-10' }).atual.ate.toISOString()).toBe('2026-12-11T03:00:00.000Z');
    expect(resolver({ inicio: '2026-12-20', fim: '2026-12-31' }).atual).toMatchObject({ fim: '2026-12-21', emAndamento: true });
  });

  it.each([
    [{ periodo: 'semana_que_vem' }],
    [{ inicio: '2026-12-01' }],
    [{ fim: '2026-12-01' }],
    [{ inicio: '2026-12-10', fim: '2026-12-01' }],
    [{ inicio: '2026-02-31', fim: '2026-03-01' }],
    [{ inicio: '01/12/2026', fim: '10/12/2026' }],
    [{ inicio: '2027-01-01', fim: '2027-01-02' }],
    [{ inicio: '2020-01-01', fim: '2026-12-01' }],
  ])('recusa %j com um texto que diz como corrigir', (p) => {
    const r = resolverPeriodo(p, AGORA, FUSO);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.detalhe.length).toBeGreaterThan(20);
  });
});

describe('respostas do cliente nos dois formatos (texto de hoje e id da opção)', () => {
  it.each([
    ['Ontem', 'ontem'], ['op-1', 'ontem'], ['Últimos 7 dias', 'ultimos_7_dias'], ['op-2', 'ultimos_7_dias'], ['Mês atual', 'mes_atual'], ['op-3', 'mes_atual'],
    ['outra coisa', null], [undefined, null], [3, null],
  ])('período padrão %j → %j', (valor, esperado) => expect(periodoDaResposta(valor)).toBe(esperado));

  it.each([[true, true], [false, false], ['sim', true], ['não', false], [undefined, false]])('comparar %j → %j', (v, e) => expect(compararDaResposta(v)).toBe(e));

  const agentes = [
    { id: '11111111-1111-4111-8111-111111111111', nome: 'Recepção' },
    { id: '22222222-2222-4222-8222-222222222222', nome: 'Vendas' },
    { id: '33333333-3333-4333-8333-333333333333', nome: 'Pós Vendas' },
  ];
  it.each([
    [undefined, null, []], ['', null, []], ['  ', null, []], [[], null, []], ['Todos', null, []],
    ['recepcao, VENDAS', ['Recepção', 'Vendas'], []],
    ['Recepção e Vendas', ['Recepção', 'Vendas'], []],
    ['Pós Vendas', ['Pós Vendas'], []],
    ['Vendas, Cobrança', ['Vendas'], ['Cobrança']],
    ['Cobrança', [], ['Cobrança']],
    [['22222222-2222-4222-8222-222222222222'], ['Vendas'], []],
  ])('agentes incluídos %j', (valor, nomes, ausentes) => {
    const r = agentesDaResposta(valor, agentes);
    expect(r.ids === null ? null : agentes.filter((a) => r.ids!.has(a.id)).map((a) => a.nome)).toEqual(nomes);
    expect(r.naoEncontrados).toEqual(ausentes);
  });
});

describe('primeiroDiaGuardado', () => {
  it('é o primeiro dia inteiro que o expurgo ainda não alcançou', () => {
    const d = primeiroDiaGuardado(AGORA, 90, FUSO);
    expect(d.data).toBe('2026-09-23');
    expect(d.instante.toISOString()).toBe('2026-09-23T03:00:00.000Z');
  });
});
