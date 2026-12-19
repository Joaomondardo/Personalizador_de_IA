// Frente H, item 1: horário de funcionamento da empresa (regras puras). A semana começa na segunda; passos de 15 min; até 2 períodos.
import { describe, expect, it } from 'vitest';
import {
  type DiaEmpresa,
  type HorarioEmpresa,
  horarioCanonico,
  horariosIguais,
  lerHorarioEmpresa,
  linhasDoHorario,
  MENSAGENS_HORARIO,
  momentoNoFuso,
  normalizarHorario,
  problemasDoHorario,
  resumoDoHorario,
  situacaoDoHorario,
} from '../domain/horario-empresa';

const fechado: DiaEmpresa = { aberto: false, periodos: [] };
const util: DiaEmpresa = { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:30', fim: '18:00' }] };
/** Segunda a sexta 08:00–12:00 e 13:30–18:00; sábado 09:00–13:00; domingo fechado. */
const comercial: HorarioEmpresa = { dias: [util, util, util, util, util, { aberto: true, periodos: [{ inicio: '09:00', fim: '13:00' }] }, fechado] };
const comDia = (i: number, dia: DiaEmpresa, base: HorarioEmpresa = comercial): HorarioEmpresa => ({ dias: base.dias.map((d, j) => (j === i ? dia : d)) });

// 21/12/2026 é segunda-feira. São Paulo = UTC-3 (sem horário de verão).
const sp = (iso: string) => new Date(`${iso}-03:00`);

describe('horário da empresa: validação', () => {
  it('horário comercial válido não tem problemas', () => {
    expect(problemasDoHorario(comercial)).toEqual([]);
  });

  it('fim antes do início (ou igual) acusa no campo do fim', () => {
    expect(problemasDoHorario(comDia(2, { aberto: true, periodos: [{ inicio: '18:00', fim: '08:00' }] }))).toEqual([
      { campo: 'horario.dias.2.periodos.0.fim', mensagem: MENSAGENS_HORARIO.fimAntes },
    ]);
    expect(problemasDoHorario(comDia(0, { aberto: true, periodos: [{ inicio: '08:00', fim: '08:00' }] }))[0]?.mensagem).toBe(MENSAGENS_HORARIO.fimAntes);
  });

  it('só de 15 em 15 minutos e no formato 24 h; 24:00 só como fim; 00:00 não é fim', () => {
    const p = (inicio: string, fim: string) => problemasDoHorario(comDia(0, { aberto: true, periodos: [{ inicio, fim }] })).map((x) => x.campo);
    expect(p('08:10', '12:00')).toEqual(['horario.dias.0.periodos.0.inicio']);
    expect(p('08:00', '12:05')).toEqual(['horario.dias.0.periodos.0.fim']);
    expect(p('8:00', '12:00')).toEqual(['horario.dias.0.periodos.0.inicio']);
    expect(p('24:00', '24:00')).toContain('horario.dias.0.periodos.0.inicio');
    expect(p('08:00 PM', '12:00')).toEqual(['horario.dias.0.periodos.0.inicio']);
    expect(p('00:00', '00:00')).toEqual(['horario.dias.0.periodos.0.fim']);
    expect(p('18:00', '24:00')).toEqual([]);
    expect(p('00:00', '23:45')).toEqual([]);
  });

  it('dia aberto precisa de 1 ou 2 períodos, em ordem e sem sobrepor', () => {
    expect(problemasDoHorario(comDia(1, { aberto: true, periodos: [] }))).toEqual([{ campo: 'horario.dias.1.periodos', mensagem: MENSAGENS_HORARIO.semPeriodo }]);
    const tres = { aberto: true, periodos: [{ inicio: '06:00', fim: '07:00' }, { inicio: '08:00', fim: '09:00' }, { inicio: '10:00', fim: '11:00' }] };
    expect(problemasDoHorario(comDia(1, tres))).toEqual([{ campo: 'horario.dias.1.periodos', mensagem: MENSAGENS_HORARIO.muitosPeriodos }]);
    const sobrepostos = { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '11:00', fim: '18:00' }] };
    expect(problemasDoHorario(comDia(1, sobrepostos))).toEqual([{ campo: 'horario.dias.1.periodos.1.inicio', mensagem: MENSAGENS_HORARIO.sobreposto }]);
    // Encostados (fecha 12:00, reabre 12:00) valem.
    expect(problemasDoHorario(comDia(1, { aberto: true, periodos: [{ inicio: '08:00', fim: '12:00' }, { inicio: '12:00', fim: '18:00' }] }))).toEqual([]);
  });

  it('dia fechado não confere os períodos e a forma guardada os descarta', () => {
    const lixo = comDia(6, { aberto: false, periodos: [{ inicio: 'xx', fim: 'yy' }] });
    expect(problemasDoHorario(lixo)).toEqual([]);
    expect(normalizarHorario(lixo).dias[6]).toEqual(fechado);
  });

  it('precisa dos sete dias', () => {
    expect(problemasDoHorario({ dias: comercial.dias.slice(0, 6) })).toEqual([{ campo: 'horario', mensagem: MENSAGENS_HORARIO.seteDias }]);
  });
});

describe('horário da empresa: leitura tolerante e comparação', () => {
  it('lê o JSON guardado; o que não tem a forma certa vira null (sem horário), nunca erro', () => {
    expect(lerHorarioEmpresa(JSON.parse(JSON.stringify(comercial)))).toEqual(comercial);
    for (const ruim of [null, undefined, 'seg 8h', 42, [], { dias: [] }, { dias: [1, 2, 3, 4, 5, 6, 7] }, comDia(0, { aberto: true, periodos: [{ inicio: '18:00', fim: '08:00' }] })]) {
      expect(lerHorarioEmpresa(ruim)).toBeNull();
    }
  });

  it('a comparação não depende da ordem das chaves; null é diferente de qualquer horário', () => {
    const embaralhado = JSON.parse(JSON.stringify(comercial).replace(/"inicio":"(\d\d:\d\d)","fim":"(\d\d:\d\d)"/g, '"fim":"$2","inicio":"$1"')) as HorarioEmpresa;
    expect(horariosIguais(comercial, embaralhado)).toBe(true);
    expect(horariosIguais(comercial, null)).toBe(false);
    expect(horariosIguais(null, null)).toBe(true);
    expect(horarioCanonico(null)).toBe('');
  });
});

describe('horário da empresa: texto para o agente', () => {
  it('uma linha por dia, de segunda a domingo, em 24 h', () => {
    expect(linhasDoHorario(comercial)).toEqual([
      'Segunda-feira: 08:00 às 12:00 e 13:30 às 18:00',
      'Terça-feira: 08:00 às 12:00 e 13:30 às 18:00',
      'Quarta-feira: 08:00 às 12:00 e 13:30 às 18:00',
      'Quinta-feira: 08:00 às 12:00 e 13:30 às 18:00',
      'Sexta-feira: 08:00 às 12:00 e 13:30 às 18:00',
      'Sábado: 09:00 às 13:00',
      'Domingo: fechado',
    ]);
    expect(resumoDoHorario(comercial).split('; ')).toHaveLength(7);
    expect(resumoDoHorario(null)).toBe('');
  });

  it('momento no fuso: dia da semana (0 = segunda) e minutos', () => {
    expect(momentoNoFuso(sp('2026-12-21T10:15:00'), 'America/Sao_Paulo')).toEqual({ dia: 0, minutos: 615 });
    // O mesmo instante em Manaus (UTC-4) é uma hora antes.
    expect(momentoNoFuso(sp('2026-12-21T10:15:00'), 'America/Manaus')).toEqual({ dia: 0, minutos: 555 });
    // Domingo 23:30 em São Paulo já é segunda em UTC.
    expect(momentoNoFuso(sp('2026-12-27T23:30:00'), 'America/Sao_Paulo')).toEqual({ dia: 6, minutos: 1410 });
  });

  it('"está aberto agora?": aberta até quando, ou fechada e quando abre', () => {
    const s = (iso: string, h: HorarioEmpresa = comercial) => situacaoDoHorario(h, sp(iso), 'America/Sao_Paulo');
    expect(s('2026-12-21T10:00:00')).toBe('aberta agora, até 12:00');
    expect(s('2026-12-21T08:00:00')).toBe('aberta agora, até 12:00');
    expect(s('2026-12-21T07:59:00')).toBe('fechada agora; abre hoje às 08:00');
    expect(s('2026-12-21T12:00:00')).toBe('fechada agora; abre hoje às 13:30');
    expect(s('2026-12-21T19:00:00')).toBe('fechada agora; abre amanhã às 08:00');
    expect(s('2026-12-26T14:00:00')).toBe('fechada agora; abre segunda-feira às 08:00');
    expect(s('2026-12-27T10:00:00')).toBe('fechada agora; abre amanhã às 08:00');
  });

  it('virada da meia-noite: 18:00–24:00 na sexta e 00:00–02:00 no sábado contam como um período só', () => {
    const noturno = comDia(5, { aberto: true, periodos: [{ inicio: '00:00', fim: '02:00' }] }, comDia(4, { aberto: true, periodos: [{ inicio: '18:00', fim: '24:00' }] }));
    expect(situacaoDoHorario(noturno, sp('2026-12-25T23:00:00'))).toBe('aberta agora, até 02:00 de sábado');
    expect(situacaoDoHorario(noturno, sp('2026-12-26T01:00:00'))).toBe('aberta agora, até 02:00');
    expect(situacaoDoHorario(comDia(4, { aberto: true, periodos: [{ inicio: '18:00', fim: '24:00' }] }), sp('2026-12-25T23:00:00'))).toBe('aberta agora, até a meia-noite');
  });

  it('todos os dias fechados', () => {
    expect(situacaoDoHorario({ dias: Array.from({ length: 7 }, () => fechado) }, sp('2026-12-21T10:00:00'))).toBe('fechada agora; nenhum dia aberto no horário cadastrado');
  });
});
