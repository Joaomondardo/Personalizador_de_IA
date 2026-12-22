import { describe, expect, it } from 'vitest';
import { agregarPorDia, type Atendimento, fotoDosAbertos, OUTROS, valoresDesconhecidos } from '../domain/agregacao';
import { CONFIGURACAO_PADRAO, normalizarConfiguracao } from '../domain/configuracao';
import { minutosDeFuncionamento } from '../domain/horario-funcionamento';
import { diasDaColeta } from '../domain/janelas';

const FUSO = 'America/Sao_Paulo';
const d = (t: string) => new Date(t);
const at = (o: Partial<Atendimento> = {}): Atendimento => ({
  id: 'a1', status: 'COMPLETED', tipo: 'INDIVIDUAL', origem: 'Contato', equipeId: 'eq1', atendenteId: null, canalId: 'c1', comRobo: true,
  criadoEm: d('2026-12-10T12:00:00Z'), inicioEm: d('2026-12-10T12:00:00Z'), fimEm: d('2026-12-10T12:10:00Z'), primeiraRespostaEm: null, ultimaInteracaoEm: null, naoLidas: 0, ...o,
});
const horarioComercial = { dias: [0, 1, 2, 3, 4, 5, 6].map((i) => (i < 5 ? { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:00', fim: '18:00' }] } : { aberto: false, periodos: [] })) };

describe('configuração da Upp (gestores.numeros)', () => {
  it('sem valor ou com valor torto vale o padrão, campo a campo', () => {
    for (const v of [null, undefined, 3, 'x', []]) expect(normalizarConfiguracao(v)).toEqual(CONFIGURACAO_PADRAO);
    expect(normalizarConfiguracao({ intervaloColetaMinutos: 4, desatualizadoMinutos: 60, paradoMinutos: 'x', soRobo: 'x', maxPaginasPorColeta: 0, statusAbertos: ['PENDING; DROP'] })).toEqual({ ...CONFIGURACAO_PADRAO, desatualizadoMinutos: 60 });
  });
  it('padrões da especificação', () => {
    expect(CONFIGURACAO_PADRAO).toEqual({ intervaloColetaMinutos: 15, desatualizadoMinutos: 45, paradoMinutos: 30, soRobo: 'robo_sem_atendente', maxPaginasPorColeta: 50, statusAbertos: ['PENDING', 'STARTED', 'IN_PROGRESS'] });
  });
});

describe('dias lidos por coleta', () => {
  it('recentes: 7 dias antes de hoje; releitura: do primeiro dia do mês anterior até a véspera dos recentes, no fuso da empresa', () => {
    // 01:00 UTC de 22/12 ainda é 21/12 em São Paulo.
    expect(diasDaColeta(d('2026-12-22T01:00:00Z'), FUSO)).toEqual({ hoje: '2026-12-21', inicioRecentes: '2026-12-14', inicioReleitura: '2026-11-01' });
    expect(diasDaColeta(d('2027-01-03T15:00:00Z'), FUSO)).toEqual({ hoje: '2027-01-03', inicioRecentes: '2026-12-27', inicioReleitura: '2026-12-01' });
  });
});

describe('números por dia', () => {
  it('recebido conta no dia de criação e concluído no dia do fim, no fuso da empresa', () => {
    const linhas = agregarPorDia([at({ criadoEm: d('2026-12-11T01:00:00Z'), inicioEm: d('2026-12-11T01:00:00Z'), fimEm: d('2026-12-11T14:00:00Z') })], 'robo_sem_atendente', FUSO, CONFIGURACAO_PADRAO.statusAbertos);
    expect(linhas).toHaveLength(2);
    expect(linhas.find((l) => l.dia === '2026-12-10')).toMatchObject({ criadoDia: '2026-12-10', recebidos: 1, concluidos: 0, qtdTempoAtendimento: 0 });
    expect(linhas.find((l) => l.dia === '2026-12-11')).toMatchObject({ criadoDia: '2026-12-10', recebidos: 0, concluidos: 1, concluidosSoRobo: 1, somaTempoAtendimentoS: 13 * 3600, qtdTempoAtendimento: 1 });
  });
  it('soma o mesmo grupo e separa equipe, atendente, canal, origem e tipo', () => {
    const linhas = agregarPorDia([at(), at({ id: 'a2' }), at({ id: 'a3', equipeId: null, atendenteId: 'u1' })], 'robo_sem_atendente', FUSO, CONFIGURACAO_PADRAO.statusAbertos);
    expect(linhas).toHaveLength(2);
    expect(linhas.find((l) => l.equipeId === 'eq1')).toMatchObject({ recebidos: 2, concluidos: 2, somaTempoAtendimentoS: 1200, qtdTempoAtendimento: 2 });
    expect(linhas.find((l) => l.equipeId === '')).toMatchObject({ atendenteId: 'u1', concluidos: 1, concluidosSoRobo: 0 });
  });
  it('campo nulo não vira zero medido: sem início, sem primeira resposta ou com data invertida fica fora da quantidade', () => {
    const [l] = agregarPorDia([at({ inicioEm: null }), at({ inicioEm: d('2026-12-10T13:00:00Z'), primeiraRespostaEm: d('2026-12-10T11:00:00Z') }), at({ primeiraRespostaEm: d('2026-12-10T12:01:30Z') })], 'robo_sem_atendente', FUSO, CONFIGURACAO_PADRAO.statusAbertos);
    expect(l).toMatchObject({ recebidos: 3, concluidos: 3, qtdTempoAtendimento: 1, somaTempoAtendimentoS: 600, qtdPrimeiraResposta: 1, somaPrimeiraRespostaS: 90 });
  });
  it('só COMPLETED com data de fim conta como concluído', () => {
    const [l] = agregarPorDia([at({ status: 'IN_PROGRESS' }), at({ fimEm: null })], 'robo_sem_atendente', FUSO, CONFIGURACAO_PADRAO.statusAbertos);
    expect(l).toMatchObject({ recebidos: 2, concluidos: 0 });
  });
  it('"só robô": com robô e sem atendente; a outra definição dispensa o robô', () => {
    const itens = [at(), at({ comRobo: false }), at({ atendenteId: 'u1' })];
    const total = (def: 'robo_sem_atendente' | 'sem_atendente') => agregarPorDia(itens, def, FUSO, CONFIGURACAO_PADRAO.statusAbertos).reduce((n, l) => n + l.concluidosSoRobo, 0);
    expect(total('robo_sem_atendente')).toBe(1);
    expect(total('sem_atendente')).toBe(2);
  });
  it('status, tipo ou origem desconhecidos contam em "outros" e são listados para o aviso, sem dado fora do formato de código', () => {
    const itens = [at({ status: 'HIDDEN', tipo: 'GROUP', origem: 'Fulano (48) 99999-1234' })];
    const [l] = agregarPorDia(itens, 'robo_sem_atendente', FUSO, CONFIGURACAO_PADRAO.statusAbertos);
    expect(l).toMatchObject({ tipo: OUTROS, origem: OUTROS, recebidos: 1, recebidosStatusOutros: 1 });
    expect(valoresDesconhecidos(itens, CONFIGURACAO_PADRAO.statusAbertos)).toEqual(['origem=(fora do formato)', 'status=HIDDEN', 'tipo=GROUP']);
  });
});

describe('minutos dentro do horário de funcionamento', () => {
  it('conta só os períodos abertos; atravessa almoço, noite e fim de semana', () => {
    // sexta 18/12 17:50 até segunda 21/12 08:15, horário de Brasília
    expect(minutosDeFuncionamento(d('2026-12-18T20:50:00Z'), d('2026-12-21T11:15:00Z'), horarioComercial, FUSO)).toBe(25);
    expect(minutosDeFuncionamento(d('2026-12-21T14:50:00Z'), d('2026-12-21T16:10:00Z'), horarioComercial, FUSO)).toBe(20);
  });
  it('sem horário cadastrado conta o tempo corrido; intervalo invertido é zero', () => {
    expect(minutosDeFuncionamento(d('2026-12-20T10:00:00Z'), d('2026-12-20T11:00:00Z'), null, FUSO)).toBe(60);
    expect(minutosDeFuncionamento(d('2026-12-20T11:00:00Z'), d('2026-12-20T10:00:00Z'), null, FUSO)).toBe(0);
  });
  it('interação muito antiga não custa uma volta por dia sem fim', () => {
    expect(minutosDeFuncionamento(d('2001-01-01T00:00:00Z'), d('2026-12-21T16:10:00Z'), horarioComercial, FUSO)).toBeGreaterThan(30);
  });
});

describe('foto dos abertos', () => {
  const agora = d('2026-12-21T14:00:00Z'); // segunda, 11:00
  const foto = (itens: Atendimento[]) => fotoDosAbertos(itens, { paradoMinutos: 30, agora, horario: horarioComercial, fuso: FUSO });
  it('abertos, esperando (PENDING sem atendente), parados e não lidas por equipe, atendente e canal', () => {
    const linhas = foto([
      at({ status: 'PENDING', ultimaInteracaoEm: d('2026-12-21T13:00:00Z'), naoLidas: 3 }),
      at({ status: 'PENDING', ultimaInteracaoEm: d('2026-12-21T13:45:00Z'), naoLidas: 1 }),
      at({ status: 'IN_PROGRESS', ultimaInteracaoEm: null }),
      at({ status: 'PENDING', atendenteId: 'u1' }),
    ]);
    expect(linhas.find((l) => l.atendenteId === '')).toEqual({ equipeId: 'eq1', atendenteId: '', canalId: 'c1', abertos: 3, esperando: 2, parados: 1, naoLidas: 4 });
    expect(linhas.find((l) => l.atendenteId === 'u1')).toMatchObject({ abertos: 1, esperando: 0, parados: 0 });
  });
  it('fora do horário o tempo não corre: interação às 17:50 de sexta, às 08:15 de segunda, não está parado', () => {
    const l = fotoDosAbertos([at({ status: 'PENDING', ultimaInteracaoEm: d('2026-12-18T20:50:00Z') })], { paradoMinutos: 30, agora: d('2026-12-21T11:15:00Z'), horario: horarioComercial, fuso: FUSO });
    expect(l[0]!.parados).toBe(0);
  });
});
