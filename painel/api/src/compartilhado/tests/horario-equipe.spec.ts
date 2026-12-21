import { describe, expect, it } from 'vitest';
import { diasComFaixasJuntadas, dentroDoHorarioEquipe, linhasDoHorarioEquipe, momentoEmBrasilia, type FaixaHorario } from '../domain/horario';

// Horário da EQUIPE do agente (DEV-364): a conta "dentro ou fora" no horário de Brasília e as linhas do prompt. Agenda dos testes: 08–12 e 13–18.
// 21/12/2026 é segunda-feira. O horário de Brasília é UTC-3 o ano todo (sem horário de verão).

const COMERCIAL: FaixaHorario[] = [
  { dia: 1, inicio: '08:00', fim: '12:00' },
  { dia: 1, inicio: '13:00', fim: '18:00' },
];
/** Hora de Brasília da segunda-feira 21/12/2026 como instante. */
const naSegunda = (hora: number, minuto: number): Date => new Date(Date.UTC(2026, 11, 21, hora + 3, minuto));

describe('dentroDoHorarioEquipe: início vale, fim não', () => {
  it.each([
    [7, 59, false],
    [8, 0, true],
    [11, 59, true],
    [12, 0, false],
    [13, 0, true],
    [17, 59, true],
    [18, 0, false],
  ])('%i:%i dentro=%s', (hora, minuto, dentro) => {
    expect(dentroDoHorarioEquipe(COMERCIAL, naSegunda(hora, minuto))).toBe(dentro);
  });

  it('usa o horário de Brasília, não o do servidor: 11:00 UTC de segunda é 08:00 em Brasília', () => {
    expect(dentroDoHorarioEquipe(COMERCIAL, new Date('2026-12-21T11:00:00Z'))).toBe(true);
    expect(dentroDoHorarioEquipe(COMERCIAL, new Date('2026-12-21T10:59:00Z'))).toBe(false);
  });

  it('só a segunda tem faixa: terça no mesmo horário está fora', () => {
    expect(dentroDoHorarioEquipe(COMERCIAL, new Date('2026-12-22T12:00:00Z'))).toBe(false);
  });

  it('virada da meia-noite com as faixas em dois dias (22–24 na segunda e 00–02 na terça)', () => {
    const faixas: FaixaHorario[] = [
      { dia: 1, inicio: '22:00', fim: '24:00' },
      { dia: 2, inicio: '00:00', fim: '02:00' },
    ];
    expect(dentroDoHorarioEquipe(faixas, naSegunda(23, 59))).toBe(true);
    expect(dentroDoHorarioEquipe(faixas, new Date('2026-12-22T03:00:00Z'))).toBe(true); // terça 00:00 em Brasília
    expect(dentroDoHorarioEquipe(faixas, new Date('2026-12-22T04:59:00Z'))).toBe(true); // terça 01:59
    expect(dentroDoHorarioEquipe(faixas, new Date('2026-12-22T05:00:00Z'))).toBe(false); // terça 02:00
    expect(dentroDoHorarioEquipe(faixas, naSegunda(21, 59))).toBe(false);
  });

  it('sem faixas devolve falso (quem chama só consulta com horário cadastrado)', () => {
    expect(dentroDoHorarioEquipe([], naSegunda(10, 0))).toBe(false);
  });

  it('momentoEmBrasilia: domingo é 0 e a meia-noite é 0 minutos', () => {
    expect(momentoEmBrasilia(new Date('2026-12-20T03:00:00Z'))).toEqual({ dia: 0, minutos: 0 });
    expect(momentoEmBrasilia(naSegunda(9, 30))).toEqual({ dia: 1, minutos: 570 });
  });
});

describe('linhasDoHorarioEquipe', () => {
  it('uma linha por dia, de domingo a sábado, com "sem atendimento" nos dias vazios', () => {
    expect(linhasDoHorarioEquipe(COMERCIAL)).toEqual([
      'Domingo: sem atendimento',
      'Segunda-feira: 08:00 às 12:00 e 13:00 às 18:00',
      'Terça-feira: sem atendimento',
      'Quarta-feira: sem atendimento',
      'Quinta-feira: sem atendimento',
      'Sexta-feira: sem atendimento',
      'Sábado: sem atendimento',
    ]);
  });

  it('junta as faixas que se encontram antes de escrever', () => {
    expect(linhasDoHorarioEquipe([{ dia: 3, inicio: '08:00', fim: '12:00' }, { dia: 3, inicio: '12:00', fim: '14:00' }])[3]).toBe('Quarta-feira: 08:00 às 14:00');
  });
});

describe('diasComFaixasJuntadas (aviso curto da tela)', () => {
  it('diz em que dias houve junção, e só neles', () => {
    expect(diasComFaixasJuntadas([{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 1, inicio: '11:00', fim: '14:00' }, { dia: 2, inicio: '08:00', fim: '12:00' }])).toEqual([1]);
  });
  it('faixas separadas por um intervalo não geram aviso', () => {
    expect(diasComFaixasJuntadas(COMERCIAL)).toEqual([]);
  });
  it('valor torto não explode: sem aviso', () => {
    expect(diasComFaixasJuntadas('x')).toEqual([]);
    expect(diasComFaixasJuntadas([{ dia: 9 }])).toEqual([]);
  });
});
