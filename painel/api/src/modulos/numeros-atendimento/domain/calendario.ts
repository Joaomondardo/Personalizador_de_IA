import { type HorarioEmpresa, minutosDoDia } from '../../../compartilhado/domain/horario-empresa';

const MINUTO = 60_000;
const formatos = new Map<string, Intl.DateTimeFormat>();

/** O relógio de parede no fuso, como se fosse UTC. */
function parede(instante: number, fuso: string): number {
  let f = formatos.get(fuso);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formatos.set(fuso, f);
  }
  const p = Object.fromEntries(f.formatToParts(instante).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
}

/** `AAAA-MM-DD` do instante no fuso. */
export function diaLocal(instante: Date, fuso: string): string {
  return new Date(parede(instante.getTime(), fuso)).toISOString().slice(0, 10);
}

/** Instante em que o relógio do fuso marca `minutos` depois da meia-noite de `dia`. */
function instanteDe(dia: string, minutos: number, fuso: string): number {
  const alvo = Date.parse(`${dia}T00:00:00Z`) + minutos * MINUTO;
  // Duas voltas: a primeira acha o desvio perto do alvo, a segunda corrige na virada do horário de verão.
  let t = alvo;
  for (let i = 0; i < 2; i += 1) t += alvo - parede(t, fuso);
  return t;
}

export function inicioDoDia(dia: string, fuso: string): Date {
  return new Date(instanteDe(dia, 0, fuso));
}

export function somarDias(dia: string, dias: number): string {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + dias * 1440 * MINUTO).toISOString().slice(0, 10);
}

export function primeiroDiaDoMesAnterior(dia: string): string {
  const [ano, mes] = dia.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(ano, mes - 2, 1)).toISOString().slice(0, 10);
}

/**
 * Minutos entre `desde` e `ate` dentro do horário de funcionamento. Sem horário cadastrado, o tempo corrido. Para de contar ao passar de
 * `teto`: um atendimento esquecido há anos não percorre o calendário inteiro.
 */
export function minutosAbertos(desde: Date, ate: Date, horario: HorarioEmpresa | null, fuso: string, teto: number): number {
  const [inicio, fim] = [desde.getTime(), ate.getTime()];
  if (fim <= inicio) return 0;
  if (!horario) return (fim - inicio) / MINUTO;
  if (!horario.dias.some((d) => d.aberto && d.periodos.length > 0)) return 0;
  let total = 0;
  const ultimo = diaLocal(ate, fuso);
  for (let dia = diaLocal(desde, fuso); dia <= ultimo && total <= teto; dia = somarDias(dia, 1)) {
    // Domingo é 0 em JavaScript; o horário da empresa começa na segunda.
    const d = horario.dias[(new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7]!;
    for (const p of d.aberto ? d.periodos : []) {
      const a = Math.max(inicio, instanteDe(dia, minutosDoDia(p.inicio), fuso));
      const b = Math.min(fim, instanteDe(dia, minutosDoDia(p.fim), fuso));
      if (b > a) total += (b - a) / MINUTO;
    }
  }
  return total;
}
