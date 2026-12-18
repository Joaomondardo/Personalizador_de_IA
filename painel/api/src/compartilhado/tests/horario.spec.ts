import { describe, expect, it } from 'vitest';
import { excedeMaximoFaixas, type FaixaHorario, faixaHorarioValida, juntarFaixas, MAXIMO_FAIXAS, minutosDoHorario } from '../domain/horario';

// Horário da equipe (docs/especificacoes/dev-364-horarios.md, seções 1 e 3): faixas por dia, borda [início, fim),
// fim "24:00" aceito, sobrepostas e as que só encostam juntadas ao salvar, nunca entre dias diferentes.

const f = (dia: number, inicio: string, fim: string): FaixaHorario => ({ dia, inicio, fim });

describe('minutosDoHorario', () => {
  it('converte HH:MM em minutos do dia, com 24:00 = 1440', () => {
    expect(minutosDoHorario('00:00')).toBe(0);
    expect(minutosDoHorario('08:30')).toBe(510);
    expect(minutosDoHorario('23:59')).toBe(1439);
    expect(minutosDoHorario('24:00')).toBe(1440);
  });
});

describe('faixaHorarioValida', () => {
  it('aceita faixa comum e fim 24:00', () => {
    expect(faixaHorarioValida(f(1, '08:00', '18:00'))).toBe(true);
    expect(faixaHorarioValida(f(5, '22:00', '24:00'))).toBe(true);
    expect(faixaHorarioValida(f(6, '00:00', '02:00'))).toBe(true);
    expect(faixaHorarioValida(f(0, '00:00', '24:00'))).toBe(true);
  });

  it('recusa início 24:00', () => {
    expect(faixaHorarioValida(f(1, '24:00', '24:00'))).toBe(false);
  });

  it('recusa início igual ou depois do fim (inclusive fim 00:00)', () => {
    expect(faixaHorarioValida(f(1, '18:00', '18:00'))).toBe(false);
    expect(faixaHorarioValida(f(1, '18:00', '08:00'))).toBe(false);
    expect(faixaHorarioValida(f(1, '22:00', '00:00'))).toBe(false);
  });

  it('recusa dia fora de 0 a 6 e hora fora do formato HH:MM', () => {
    expect(faixaHorarioValida(f(7, '08:00', '18:00'))).toBe(false);
    expect(faixaHorarioValida(f(-1, '08:00', '18:00'))).toBe(false);
    expect(faixaHorarioValida(f(1.5, '08:00', '18:00'))).toBe(false);
    expect(faixaHorarioValida(f(1, '8:00', '18:00'))).toBe(false);
    expect(faixaHorarioValida(f(1, '08:00', '18:60'))).toBe(false);
    expect(faixaHorarioValida(f(1, '08:00', '24:01'))).toBe(false);
    expect(faixaHorarioValida(f(1, '08:00', '25:00'))).toBe(false);
  });

  it('recusa valor que não é faixa', () => {
    expect(faixaHorarioValida(null)).toBe(false);
    expect(faixaHorarioValida({ dia: 1, inicio: '08:00' })).toBe(false);
    expect(faixaHorarioValida({ dia: '1', inicio: '08:00', fim: '18:00' })).toBe(false);
  });
});

describe('juntarFaixas', () => {
  it('junta faixas sobrepostas no mesmo dia e informa o dia', () => {
    expect(juntarFaixas([f(1, '08:00', '12:00'), f(1, '11:00', '14:00')])).toEqual({ faixas: [f(1, '08:00', '14:00')], diasJuntados: [1] });
  });

  it('junta uma faixa que está dentro da outra', () => {
    expect(juntarFaixas([f(2, '08:00', '18:00'), f(2, '10:00', '12:00')])).toEqual({ faixas: [f(2, '08:00', '18:00')], diasJuntados: [2] });
  });

  it('junta faixas que só encostam', () => {
    expect(juntarFaixas([f(3, '08:00', '12:00'), f(3, '12:00', '14:00')])).toEqual({ faixas: [f(3, '08:00', '14:00')], diasJuntados: [3] });
  });

  it('nunca junta entre dias diferentes, nem 24:00 de um dia com 00:00 do seguinte', () => {
    const faixas = [f(1, '08:00', '12:00'), f(2, '11:00', '14:00'), f(5, '22:00', '24:00'), f(6, '00:00', '02:00')];
    expect(juntarFaixas(faixas)).toEqual({ faixas, diasJuntados: [] });
  });

  it('faixas separadas por um intervalo continuam separadas', () => {
    expect(juntarFaixas([f(1, '13:00', '18:00'), f(1, '08:00', '12:00')])).toEqual({
      faixas: [f(1, '08:00', '12:00'), f(1, '13:00', '18:00')],
      diasJuntados: [],
    });
  });

  it('junta em cadeia e devolve as faixas ordenadas por dia e início', () => {
    const r = juntarFaixas([f(4, '14:00', '16:00'), f(0, '09:00', '10:00'), f(4, '08:00', '12:00'), f(4, '11:00', '14:00')]);
    expect(r).toEqual({ faixas: [f(0, '09:00', '10:00'), f(4, '08:00', '16:00')], diasJuntados: [4] });
  });

  it('faixa repetida conta como junção', () => {
    expect(juntarFaixas([f(1, '08:00', '12:00'), f(1, '08:00', '12:00')])).toEqual({ faixas: [f(1, '08:00', '12:00')], diasJuntados: [1] });
  });

  it('lista vazia continua vazia', () => {
    expect(juntarFaixas([])).toEqual({ faixas: [], diasJuntados: [] });
  });

  it('não altera a lista recebida', () => {
    const faixas = [f(1, '11:00', '14:00'), f(1, '08:00', '12:00')];
    const copia = structuredClone(faixas);
    juntarFaixas(faixas);
    expect(faixas).toEqual(copia);
  });
});

describe('limite de faixas', () => {
  it('o máximo é 28', () => {
    expect(MAXIMO_FAIXAS).toBe(28);
  });

  it('é contado depois de juntar', () => {
    const separadas = Array.from({ length: 28 }, (_, i) => f(i % 7, `${String(Math.floor(i / 7) * 2).padStart(2, '0')}:00`, `${String(Math.floor(i / 7) * 2 + 1).padStart(2, '0')}:00`));
    const comRepetida = [...separadas, separadas[0]!];
    expect(comRepetida).toHaveLength(29);
    expect(excedeMaximoFaixas(comRepetida)).toBe(false);
    expect(excedeMaximoFaixas([...separadas, f(0, '20:00', '21:00')])).toBe(true);
  });
});
