// Horário de funcionamento da EMPRESA (Frente H, item 1; tela "Sobre a empresa"). Funções puras.
// Não confundir com `horario.ts` (horário da equipe humana no agente, faixas por dia 0 = domingo): aqui a semana começa na segunda e
// o horário só informa o agente ("que horas abre?", "está aberto agora?"). Fora do horário o agente continua atendendo.
// Regras aprovadas pelo João em 21/12: cada dia com Aberto/Fechado e até 2 períodos; passos de 15 min; fuso America/Sao_Paulo.

/** Ordem da tela e do prompt: segunda (0) a domingo (6). */
export const DIAS_DA_SEMANA_EMPRESA = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'] as const;

/** Seletor de hora: minutos de 15 em 15. */
export const PASSO_MINUTOS_HORARIO = 15;
export const MAXIMO_PERIODOS_POR_DIA = 2;
/** Fuso da empresa (aprovado pelo João em 21/12): sem seletor na tela por enquanto; o motor recebe este fuso para a data e hora atuais. */
export const FUSO_EMPRESA_PADRAO = 'America/Sao_Paulo';
/** Fim do dia: só como fim de período ("aberto até a meia-noite"). */
export const FIM_DO_DIA_EMPRESA = '24:00';

export interface PeriodoEmpresa {
  /** "HH:MM", de 00:00 a 23:45. */
  inicio: string;
  /** "HH:MM", de 00:15 a 24:00, depois do início. */
  fim: string;
}

export interface DiaEmpresa {
  aberto: boolean;
  /** Vazia quando fechado; 1 ou 2 períodos quando aberto, em ordem e sem sobrepor. */
  periodos: PeriodoEmpresa[];
}

/** Sete dias, de segunda a domingo. Horário não informado é `null` (o agente diz que não sabe). */
export interface HorarioEmpresa {
  dias: DiaEmpresa[];
}

export interface ProblemaHorario {
  /** Caminho do campo, ex.: `horario.dias.0.periodos.1.fim`. */
  campo: string;
  mensagem: string;
}

// Textos aprovados pelo João em 21/12.
export const MENSAGENS_HORARIO = {
  formato: 'Use um horário de 00:00 a 23:45, de 15 em 15 minutos.',
  formatoFim: 'Use um horário de 00:15 a 24:00, de 15 em 15 minutos.',
  fimAntes: 'O fim vem antes do início.',
  semPeriodo: 'Informe ao menos um período ou marque o dia como fechado.',
  muitosPeriodos: `Use no máximo ${MAXIMO_PERIODOS_POR_DIA} períodos por dia.`,
  sobreposto: 'O segundo período precisa começar depois do fim do primeiro.',
  seteDias: 'Informe os sete dias da semana.',
} as const;

const HORA = /^([01]\d|2[0-3]):(00|15|30|45)$/;

/** Minutos desde 00:00 ("24:00" vale 1440). Espera um horário já conferido. */
export function minutosDoDia(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

function horaDeMinutos(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

const inicioValido = (v: unknown): v is string => typeof v === 'string' && HORA.test(v);
const fimValido = (v: unknown): v is string => typeof v === 'string' && ((HORA.test(v) && v !== '00:00') || v === FIM_DO_DIA_EMPRESA);

/** Todos os problemas do horário, por campo (vazio = válido). */
export function problemasDoHorario(h: HorarioEmpresa): ProblemaHorario[] {
  const problemas: ProblemaHorario[] = [];
  if (!Array.isArray(h.dias) || h.dias.length !== DIAS_DA_SEMANA_EMPRESA.length) return [{ campo: 'horario', mensagem: MENSAGENS_HORARIO.seteDias }];
  h.dias.forEach((dia, d) => {
    const base = `horario.dias.${d}`;
    if (!dia.aberto) return;
    if (dia.periodos.length === 0) problemas.push({ campo: `${base}.periodos`, mensagem: MENSAGENS_HORARIO.semPeriodo });
    if (dia.periodos.length > MAXIMO_PERIODOS_POR_DIA) problemas.push({ campo: `${base}.periodos`, mensagem: MENSAGENS_HORARIO.muitosPeriodos });
    let fimAnterior = -1;
    dia.periodos.slice(0, MAXIMO_PERIODOS_POR_DIA).forEach((p, i) => {
      const campo = `${base}.periodos.${i}`;
      const okInicio = inicioValido(p.inicio);
      const okFim = fimValido(p.fim);
      if (!okInicio) problemas.push({ campo: `${campo}.inicio`, mensagem: MENSAGENS_HORARIO.formato });
      if (!okFim) problemas.push({ campo: `${campo}.fim`, mensagem: MENSAGENS_HORARIO.formatoFim });
      if (!okInicio || !okFim) return;
      const ini = minutosDoDia(p.inicio);
      const fim = minutosDoDia(p.fim);
      if (fim <= ini) problemas.push({ campo: `${campo}.fim`, mensagem: MENSAGENS_HORARIO.fimAntes });
      else if (ini < fimAnterior) problemas.push({ campo: `${campo}.inicio`, mensagem: MENSAGENS_HORARIO.sobreposto });
      fimAnterior = Math.max(fimAnterior, fim);
    });
  });
  return problemas;
}

/** Forma guardada: dia fechado sem períodos. Espera um horário sem problemas. */
export function normalizarHorario(h: HorarioEmpresa): HorarioEmpresa {
  return { dias: h.dias.map((d) => ({ aberto: d.aberto, periodos: d.aberto ? d.periodos.map((p) => ({ inicio: p.inicio, fim: p.fim })) : [] })) };
}

/**
 * Lê o horário guardado (JSON do banco). Tolerante: o que não tem a forma esperada vira `null` (sem horário), nunca erro, para uma
 * linha antiga ou estranha não derrubar a tela nem o atendimento.
 */
export function lerHorarioEmpresa(valor: unknown): HorarioEmpresa | null {
  if (typeof valor !== 'object' || valor === null) return null;
  const dias = (valor as { dias?: unknown }).dias;
  if (!Array.isArray(dias) || dias.length !== DIAS_DA_SEMANA_EMPRESA.length) return null;
  const lidos: DiaEmpresa[] = [];
  for (const d of dias) {
    if (typeof d !== 'object' || d === null || typeof (d as DiaEmpresa).aberto !== 'boolean' || !Array.isArray((d as DiaEmpresa).periodos)) return null;
    const periodos = (d as DiaEmpresa).periodos.map((p) => ({ inicio: String(p?.inicio ?? ''), fim: String(p?.fim ?? '') }));
    lidos.push({ aberto: (d as DiaEmpresa).aberto, periodos });
  }
  const horario = { dias: lidos };
  return problemasDoHorario(horario).length === 0 ? normalizarHorario(horario) : null;
}

/** Texto canônico (hash e comparação): não depende da ordem das chaves. */
export function horarioCanonico(h: HorarioEmpresa | null): string {
  if (!h) return '';
  return JSON.stringify(h.dias.map((d) => [d.aberto, d.periodos.map((p) => [p.inicio, p.fim])]));
}

export function horariosIguais(a: HorarioEmpresa | null, b: HorarioEmpresa | null): boolean {
  return horarioCanonico(a) === horarioCanonico(b);
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const periodoEmTexto = (p: PeriodoEmpresa) => `${p.inicio} às ${p.fim}`;

/** Uma linha por dia, de segunda a domingo: "Segunda-feira: 08:00 às 12:00 e 13:30 às 18:00" ou "Domingo: fechado". */
export function linhasDoHorario(h: HorarioEmpresa): string[] {
  return h.dias.map((d, i) => `${maiuscula(DIAS_DA_SEMANA_EMPRESA[i]!)}: ${d.aberto && d.periodos.length ? d.periodos.map(periodoEmTexto).join(' e ') : 'fechado'}`);
}

/** Resumo de uma linha (histórico de versões): "Seg 08:00 às 18:00; ...; Dom fechado". */
export function resumoDoHorario(h: HorarioEmpresa | null): string {
  if (!h) return '';
  return linhasDoHorario(h).join('; ');
}

/** Dia da semana (0 = segunda) e minutos do dia de `agora` no fuso. */
export function momentoNoFuso(agora: Date, fuso: string): { dia: number; minutos: number } {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(agora);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? '';
  const dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(valor('weekday'));
  return { dia: dia < 0 ? 0 : dia, minutos: Number(valor('hour')) * 60 + Number(valor('minute')) };
}

/**
 * Situação no momento `agora` (no fuso da empresa), em texto para o prompt: aberta até quando, ou fechada e quando abre.
 * Período que termina às 24:00 e outro que começa às 00:00 do dia seguinte contam como um só ("aberta até 02:00 de sábado").
 */
export function situacaoDoHorario(h: HorarioEmpresa, agora: Date, fuso: string = FUSO_EMPRESA_PADRAO): string {
  const { dia, minutos } = momentoNoFuso(agora, fuso);
  const periodos = (d: number) => {
    const x = h.dias[((d % 7) + 7) % 7]!;
    return x.aberto ? x.periodos.map((p) => ({ inicio: minutosDoDia(p.inicio), fim: minutosDoDia(p.fim) })) : [];
  };
  const atual = periodos(dia).find((p) => p.inicio <= minutos && minutos < p.fim);
  if (atual) {
    // Fecha às 24:00 e reabre às 00:00 do dia seguinte: segue aberto até o fim do primeiro período do dia seguinte.
    if (atual.fim === 1440) {
      const seguinte = periodos(dia + 1).find((p) => p.inicio === 0);
      if (seguinte) return `aberta agora, até ${horaDeMinutos(seguinte.fim)} de ${DIAS_DA_SEMANA_EMPRESA[(dia + 1) % 7]}`;
      return 'aberta agora, até a meia-noite';
    }
    return `aberta agora, até ${horaDeMinutos(atual.fim)}`;
  }
  for (let passo = 0; passo <= 7; passo += 1) {
    const proximo = periodos(dia + passo).find((p) => passo > 0 || p.inicio > minutos);
    if (!proximo) continue;
    const quando = passo === 0 ? 'hoje' : passo === 1 ? 'amanhã' : `${DIAS_DA_SEMANA_EMPRESA[(dia + passo) % 7]}`;
    return `fechada agora; abre ${quando} às ${horaDeMinutos(proximo.inicio)}`;
  }
  return 'fechada agora; nenhum dia aberto no horário cadastrado';
}
