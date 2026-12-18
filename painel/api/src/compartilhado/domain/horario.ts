// Horário da equipe humana no agente (docs/especificacoes/dev-364-horarios.md). Funções puras, sem fuso: as faixas são do
// horário de Brasília e a conta "dentro ou fora" fica no motor (motor/motor/domain/horario.py).
// Regras: faixa vale [início, fim); fim pode ser "24:00" (faixa que passa da meia-noite é cadastrada em dois dias);
// faixas sobrepostas e as que só encostam, no MESMO dia, são juntadas ao salvar, sem erro; o limite conta depois de juntar.
// Não confundir com `faixaValida` de `limites-consumo.ts`, que é de limite de consumo.

export interface FaixaHorario {
  /** 0 (domingo) a 6 (sábado). */
  dia: number;
  /** "HH:MM", de 00:00 a 23:59. */
  inicio: string;
  /** "HH:MM", de 00:01 a 24:00, depois do início. */
  fim: string;
}

/** Máximo de faixas, contadas depois de juntar (valor de 5d5ef71, ainda a confirmar). */
export const MAXIMO_FAIXAS = 28;

export const FIM_DO_DIA = '24:00';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Minutos desde 00:00. "24:00" vale 1440. Espera um horário já conferido. */
export function minutosDoHorario(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

function horaDeInicio(valor: unknown): valor is string {
  return typeof valor === 'string' && HORA.test(valor);
}

function horaDeFim(valor: unknown): valor is string {
  return typeof valor === 'string' && (HORA.test(valor) || valor === FIM_DO_DIA);
}

/** Dia de 0 a 6, início de 00:00 a 23:59, fim até 24:00 e início antes do fim. */
export function faixaHorarioValida(valor: unknown): valor is FaixaHorario {
  if (typeof valor !== 'object' || valor === null) return false;
  const { dia, inicio, fim } = valor as Record<string, unknown>;
  if (typeof dia !== 'number' || !Number.isInteger(dia) || dia < 0 || dia > 6) return false;
  if (!horaDeInicio(inicio) || !horaDeFim(fim)) return false;
  return minutosDoHorario(inicio) < minutosDoHorario(fim);
}

/** De minutos de volta para "HH:MM" (1440 vira "24:00"). */
function horario(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

/**
 * Junta, dentro de cada dia, as faixas que se sobrepõem, que ficam uma dentro da outra ou que só encostam (fim de uma = início da outra).
 * Nunca junta dias diferentes: 24:00 de um dia e 00:00 do seguinte continuam duas faixas. Devolve as faixas ordenadas por dia e início
 * e os dias em que houve junção (para o aviso da tela). Espera faixas já conferidas por `faixaHorarioValida`; não altera a lista recebida.
 */
export function juntarFaixas(faixas: readonly FaixaHorario[]): { faixas: FaixaHorario[]; diasJuntados: number[] } {
  const ordenadas = faixas
    .map((x) => ({ dia: x.dia, inicio: minutosDoHorario(x.inicio), fim: minutosDoHorario(x.fim) }))
    .sort((a, b) => a.dia - b.dia || a.inicio - b.inicio || a.fim - b.fim);
  const juntas: Array<{ dia: number; inicio: number; fim: number }> = [];
  const dias = new Set<number>();
  for (const atual of ordenadas) {
    const anterior = juntas[juntas.length - 1];
    if (anterior && anterior.dia === atual.dia && atual.inicio <= anterior.fim) {
      anterior.fim = Math.max(anterior.fim, atual.fim);
      dias.add(atual.dia);
    } else {
      juntas.push({ ...atual });
    }
  }
  return {
    faixas: juntas.map((x) => ({ dia: x.dia, inicio: horario(x.inicio), fim: horario(x.fim) })),
    diasJuntados: [...dias].sort((a, b) => a - b),
  };
}

/** O limite de faixas conta depois de juntar. */
export function excedeMaximoFaixas(faixas: readonly FaixaHorario[]): boolean {
  return juntarFaixas(faixas).faixas.length > MAXIMO_FAIXAS;
}
