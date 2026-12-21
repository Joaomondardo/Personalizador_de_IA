// Horário da equipe humana no agente (docs/especificacoes/dev-364-horarios.md). Funções puras, sem fuso: as faixas são do
// horário de Brasília e a conta "dentro ou fora" fica no motor (motor/motor/domain/horario.py).
// Regras: faixa vale [início, fim); fim pode ser "24:00" (faixa que passa da meia-noite é cadastrada em dois dias);
// faixas sobrepostas e as que só encostam, no MESMO dia, são juntadas ao salvar, sem erro; o limite conta depois de juntar.

export interface FaixaHorario {
  /** 0 (domingo) a 6 (sábado). */
  dia: number;
  /** "HH:MM", de 00:00 a 23:59. */
  inicio: string;
  /** "HH:MM", de 00:01 a 24:00, depois do início. */
  fim: string;
}

/** As duas folhas do rascunho do agente que guardam o horário da equipe. Regra fixa para todo perfil (não passam pela tabela de permissões). */
export const CAMPOS_HORARIO = ['horarios.faixas', 'horarios.mensagemFora'] as const;
export type CampoHorario = (typeof CAMPOS_HORARIO)[number];

export function ehCampoHorario(campo: string): campo is CampoHorario {
  return (CAMPOS_HORARIO as readonly string[]).includes(campo);
}

/** Limite da orientação de fora do expediente (decisão do João, 21/12): 300 caracteres, contados no texto sem os espaços das pontas. */
export const LIMITE_MENSAGEM_FORA = 300;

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

/** Fuso fixo do horário da equipe (decisão de 17/12: Brasília, sem campo de fuso na tela). */
export const FUSO_HORARIO_EQUIPE = 'America/Sao_Paulo';

const NOME_DO_DIA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'] as const;
const DIA_PELA_SIGLA: Readonly<Record<string, number>> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const FORMATO_BRASILIA = new Intl.DateTimeFormat('en-US', { timeZone: FUSO_HORARIO_EQUIPE, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/**
 * Dia da semana (0 = domingo) e minutos desde 00:00 de `agora` no horário de Brasília. Mesma conta do motor
 * (`motor/motor/domain/horario.py`): quem decide a transferência é o motor, esta cópia só serve para mostrar o estado no teste.
 */
export function momentoEmBrasilia(agora: Date): { dia: number; minutos: number } {
  const partes = Object.fromEntries(FORMATO_BRASILIA.formatToParts(agora).map((p) => [p.type, p.value]));
  return { dia: DIA_PELA_SIGLA[partes.weekday ?? ''] ?? 0, minutos: Number(partes.hour) * 60 + Number(partes.minute) };
}

/** A equipe está atendendo em `agora`? Faixa vale [início, fim). Sem faixas, devolve `false`: quem chama só consulta com horário cadastrado. */
export function dentroDoHorarioEquipe(faixas: readonly FaixaHorario[], agora: Date): boolean {
  const { dia, minutos } = momentoEmBrasilia(agora);
  return faixas.some((f) => f.dia === dia && minutosDoHorario(f.inicio) <= minutos && minutos < minutosDoHorario(f.fim));
}

/** Uma linha por dia, de domingo a sábado, para o prompt: "Segunda-feira: 08:00 às 12:00 e 13:00 às 18:00" ou "Sábado: sem atendimento". */
export function linhasDoHorarioEquipe(faixas: readonly FaixaHorario[]): string[] {
  const { faixas: juntas } = juntarFaixas(faixas);
  return NOME_DO_DIA.map((nome, dia) => {
    const doDia = juntas.filter((f) => f.dia === dia).map((f) => `${f.inicio} às ${f.fim}`);
    return `${nome}: ${doDia.length ? doDia.join(' e ') : 'sem atendimento'}`;
  });
}

/** Dias (0 a 6) em que o pedido do cliente tinha faixas que se encontravam e foram juntadas ao salvar: a tela mostra o aviso curto. */
export function diasComFaixasJuntadas(valor: unknown): number[] {
  return Array.isArray(valor) && valor.every(faixaHorarioValida) ? juntarFaixas(valor).diasJuntados : [];
}
