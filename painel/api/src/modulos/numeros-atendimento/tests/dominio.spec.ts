import { describe, expect, it } from 'vitest';
import type { HorarioEmpresa } from '../../../compartilhado/domain/horario-empresa';
import type { AtendimentoDoCanal } from '../../canais/application/api/atendimentos-canal.api';
import { AJUSTES_PADRAO, normalizarAjustes } from '../domain/ajustes';
import { inicioDoDia, minutosAbertos, primeiroDiaDoMesAnterior, somarDias, diaLocal } from '../domain/calendario';
import { agregarFoto, agregarPorDia } from '../domain/agregacao';

const FUSO = 'America/Sao_Paulo';
const d = (t: string) => new Date(t);
const at = (x: Partial<AtendimentoDoCanal> = {}): AtendimentoDoCanal => ({
  id: 's', status: 'COMPLETED', criadoEm: d('2026-12-21T13:00:00Z'), iniciadoEm: d('2026-12-21T13:00:00Z'), terminadoEm: d('2026-12-21T13:10:00Z'), primeiraRespostaEm: null,
  ultimaInteracaoEm: null, atualizadoEm: null, equipeId: 'e1', atendenteId: '', canalId: 'c1', temRobo: true, origem: 'Contato', tipo: 'INDIVIDUAL', naoLidas: 0, ...x,
});
const util = { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:00', fim: '18:00' }] };
const fechado = { aberto: false, periodos: [] };
const HORARIO: HorarioEmpresa = { dias: [util, util, util, util, util, fechado, fechado] };

describe('ajustes da Upp', () => {
  it('aprovados pelo João: 15, 45, 30 e 50; cada valor inválido cai no padrão sozinho', () => {
    expect(AJUSTES_PADRAO).toEqual({ intervaloColetaMinutos: 15, desatualizadoMinutos: 45, paradoMinutos: 30, maxPaginasPorColeta: 50 });
    for (const v of [null, 3, 'x', []]) expect(normalizarAjustes(v)).toEqual(AJUSTES_PADRAO);
    expect(normalizarAjustes({ intervaloColetaMinutos: 4, paradoMinutos: 60, desatualizadoMinutos: '9', maxPaginasPorColeta: 1 })).toEqual({ ...AJUSTES_PADRAO, paradoMinutos: 60 });
  });
});

describe('calendário no fuso da empresa', () => {
  it('o dia vira à meia-noite de São Paulo, não de Londres', () => {
    expect(diaLocal(d('2026-12-21T02:59:59.999Z'), FUSO)).toBe('2026-12-20');
    expect(diaLocal(d('2026-12-21T03:00:00Z'), FUSO)).toBe('2026-12-21');
    expect(inicioDoDia('2026-12-21', FUSO)).toEqual(d('2026-12-21T03:00:00Z'));
    // Fuso com horário de verão: a virada de março em Nova York.
    expect(inicioDoDia('2026-03-08', 'America/New_York')).toEqual(d('2026-03-08T05:00:00Z'));
    expect(inicioDoDia('2026-03-09', 'America/New_York')).toEqual(d('2026-03-09T04:00:00Z'));
  });
  it('soma dias e acha o começo do mês anterior, inclusive em janeiro', () => {
    expect(somarDias('2027-01-03', -7)).toBe('2026-12-27');
    expect(primeiroDiaDoMesAnterior('2027-01-15')).toBe('2026-12-01');
    expect(primeiroDiaDoMesAnterior('2026-12-22')).toBe('2026-11-01');
  });
  it('minutos abertos contam só o horário de funcionamento', () => {
    const m = (de: string, ate: string, h: HorarioEmpresa | null = HORARIO) => minutosAbertos(d(de), d(ate), h, FUSO, 100_000);
    expect(m('2026-12-21T12:00:00Z', '2026-12-21T12:45:00Z')).toBe(45); // seg 9h a 9h45
    expect(m('2026-12-21T14:50:00Z', '2026-12-21T16:20:00Z')).toBe(30); // atravessa o almoço
    expect(m('2026-12-18T20:50:00Z', '2026-12-21T11:10:00Z')).toBe(20); // sexta 17h50 a segunda 8h10
    expect(m('2026-12-19T12:00:00Z', '2026-12-20T12:00:00Z')).toBe(0); // fim de semana
    expect(m('2026-12-19T12:00:00Z', '2026-12-19T13:00:00Z', null)).toBe(60); // sem horário cadastrado: tempo corrido
    expect(m('2020-01-01T12:00:00Z', '2026-12-19T13:00:00Z', { dias: Array(7).fill(fechado) })).toBe(0);
    expect(minutosAbertos(d('2026-12-01T12:00:00Z'), d('2026-12-21T13:00:00Z'), HORARIO, FUSO, 30)).toBeGreaterThan(30); // para ao passar do teto
  });
});

describe('números por dia', () => {
  it('concluído só pelo robô, no mesmo dia', () => {
    expect(agregarPorDia([at()], FUSO).linhas).toEqual([{
      dia: '2026-12-21', diaCriacao: '2026-12-21', equipeId: 'e1', atendenteId: '', canalId: 'c1', origem: 'Contato', tipo: 'INDIVIDUAL',
      recebidos: 1, concluidos: 1, concluidosSoRobo: 1, outros: 0, somaTempoAtendimentoS: 600, qtdTempoAtendimento: 1, somaPrimeiraRespostaS: 0, qtdPrimeiraResposta: 0,
    }]);
  });
  it('concluído em outro dia conta lá, ligado ao dia da criação', () => {
    const { linhas } = agregarPorDia([at({ terminadoEm: d('2026-12-22T13:00:00Z') })], FUSO);
    expect(linhas.map((l) => [l.dia, l.diaCriacao, l.recebidos, l.concluidos])).toEqual([['2026-12-21', '2026-12-21', 1, 0], ['2026-12-22', '2026-12-21', 0, 1]]);
  });
  it('com atendente, ou sem robô, não é "só pelo robô"', () => {
    for (const x of [{ atendenteId: 'u1' }, { temRobo: false }]) expect(agregarPorDia([at(x)], FUSO).linhas[0]!.concluidosSoRobo).toBe(0);
  });
  it('primeira resposta medida só onde veio; tempo sem início não é medido; diferença negativa também não', () => {
    const { linhas } = agregarPorDia([
      at({ primeiraRespostaEm: d('2026-12-21T13:02:00Z') }), at({ iniciadoEm: null }), at({ iniciadoEm: d('2026-12-21T14:00:00Z'), primeiraRespostaEm: d('2026-12-21T12:00:00Z') }),
    ], FUSO);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ recebidos: 3, concluidos: 3, qtdTempoAtendimento: 1, somaTempoAtendimentoS: 600, qtdPrimeiraResposta: 1, somaPrimeiraRespostaS: 120 });
  });
  it('sem endAt não terminou; situação desconhecida conta em outros e é relatada', () => {
    const r = agregarPorDia([at({ status: 'IN_PROGRESS', terminadoEm: null }), at({ status: 'SNOOZED', terminadoEm: null }), at({ status: 'texto com +55 48 99999-0000', terminadoEm: null })], FUSO);
    expect(r.linhas[0]).toMatchObject({ recebidos: 3, concluidos: 0, outros: 2 });
    expect(r.desconhecidos).toEqual(new Map([['SNOOZED', 1], ['(fora do formato)', 1]]));
  });
});

describe('foto de agora', () => {
  it('conta abertos, esperando, parados e não lidas por equipe, atendente e canal', () => {
    const agora = d('2026-12-21T14:00:00Z'); // segunda, 11h
    const linhas = agregarFoto([
      at({ status: 'PENDING', terminadoEm: null, ultimaInteracaoEm: d('2026-12-21T13:30:00Z'), naoLidas: 3 }), // 30 minutos: ainda não
      at({ status: 'PENDING', terminadoEm: null, ultimaInteracaoEm: d('2026-12-21T13:29:00Z') }), // 31: parado
      at({ status: 'IN_PROGRESS', terminadoEm: null, ultimaInteracaoEm: d('2026-12-18T20:55:00Z'), atendenteId: 'u1' }), // sexta 17h55: 5 + 180
      at({ status: 'STARTED', terminadoEm: null, ultimaInteracaoEm: null, atualizadoEm: d('2026-12-21T13:59:00Z'), atendenteId: 'u1', naoLidas: 1 }),
    ], { agora, horario: HORARIO, fuso: FUSO, paradoMinutos: 30 });
    expect(linhas).toEqual([
      { equipeId: 'e1', atendenteId: '', canalId: 'c1', abertos: 2, esperando: 2, parados: 1, naoLidas: 3 },
      { equipeId: 'e1', atendenteId: 'u1', canalId: 'c1', abertos: 2, esperando: 0, parados: 1, naoLidas: 1 },
    ]);
  });
});
