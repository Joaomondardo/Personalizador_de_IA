// Horario de funcionamento da empresa (Frente H, item 1): regras da tela. As mesmas da API (compartilhado/domain/horario-empresa.ts),
// para o aviso aparecer antes de salvar; quem decide e a API.
import type { DiaEmpresa, HorarioEmpresa, PeriodoEmpresa } from '../../_api/empresas';
import { TEXTOS_HORARIO as T } from './textos';

export const PASSO_MINUTOS = 15;
export const MAXIMO_PERIODOS = 2;
export const FIM_DO_DIA = '24:00';
export const MINUTOS = ['00', '15', '30', '45'] as const;

/** Inicio: 00 a 23. Fim: 00 a 24 (24 so com 00 minutos: "aberto ate a meia-noite"). */
export const horasDe = (tipo: 'inicio' | 'fim') => Array.from({ length: tipo === 'fim' ? 25 : 24 }, (_, i) => String(i).padStart(2, '0'));

const HORA = /^([01]\d|2[0-3]):(00|15|30|45)$/;
export const inicioValido = (v: string) => HORA.test(v);
export const fimValido = (v: string) => (HORA.test(v) && v !== '00:00') || v === FIM_DO_DIA;

export function minutosDoDia(hhmm: string): number {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
}

/** Sugestao para um dia que passa a ficar aberto (aprovada pelo Joao em 21/12): 08:00 as 18:00. */
export const PERIODO_PADRAO: PeriodoEmpresa = { inicio: '08:00', fim: '18:00' };
/** Segundo periodo sugerido: comeca 1 hora depois do fim do primeiro (ou no fim, se nao couber). */
export function proximoPeriodo(anterior: PeriodoEmpresa): PeriodoEmpresa {
  const fim = minutosDoDia(anterior.fim);
  const inicio = Math.min(fim + 60, 23 * 60 + 45);
  const novoFim = Math.min(inicio + 4 * 60, 24 * 60);
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { inicio: hhmm(inicio), fim: novoFim <= inicio ? FIM_DO_DIA : hhmm(novoFim) };
}

/** Horario inicial quando a pessoa decide informar (aprovado pelo Joao em 21/12): segunda a sexta 08:00 as 18:00; sabado e domingo fechados. */
export function horarioInicial(): HorarioEmpresa {
  return { dias: Array.from({ length: 7 }, (_, i) => (i < 5 ? { aberto: true, periodos: [{ ...PERIODO_PADRAO }] } : { aberto: false, periodos: [] })) };
}

/** Avisos da tela por periodo (indice do periodo -> mensagem). Vazio = sem aviso. */
export function avisosDoDia(dia: DiaEmpresa): Record<number, string> {
  const avisos: Record<number, string> = {};
  if (!dia.aberto) return avisos;
  let fimAnterior = -1;
  dia.periodos.forEach((p, i) => {
    if (!inicioValido(p.inicio) || !fimValido(p.fim)) return;
    const ini = minutosDoDia(p.inicio);
    const fim = minutosDoDia(p.fim);
    if (fim <= ini) avisos[i] = T.fimAntes;
    else if (ini < fimAnterior) avisos[i] = T.sobreposto;
    fimAnterior = Math.max(fimAnterior, fim);
  });
  return avisos;
}

export const temAvisos = (h: HorarioEmpresa | null) => Boolean(h && h.dias.some((d) => Object.keys(avisosDoDia(d)).length > 0));

/** Mesma forma que a API guarda: dia fechado sem periodos. */
export function normalizar(h: HorarioEmpresa): HorarioEmpresa {
  return { dias: h.dias.map((d) => ({ aberto: d.aberto, periodos: d.aberto ? d.periodos.map((p) => ({ inicio: p.inicio, fim: p.fim })) : [] })) };
}

export function horariosIguais(a: HorarioEmpresa | null, b: HorarioEmpresa | null): boolean {
  const canonico = (h: HorarioEmpresa | null) => (h ? JSON.stringify(normalizar(h).dias.map((d) => [d.aberto, d.periodos.map((p) => [p.inicio, p.fim])])) : '');
  return canonico(a) === canonico(b);
}

/** Copia o dia `origem` para os dias escolhidos. */
export function copiarDia(h: HorarioEmpresa, origem: number, destinos: number[]): HorarioEmpresa {
  const modelo = h.dias[origem]!;
  return { dias: h.dias.map((d, i) => (destinos.includes(i) ? { aberto: modelo.aberto, periodos: modelo.periodos.map((p) => ({ ...p })) } : d)) };
}

/** "08:00 às 12:00 e 13:30 às 18:00" ou "Fechado". */
export function textoDoDia(dia: DiaEmpresa): string {
  return dia.aberto && dia.periodos.length ? dia.periodos.map((p) => `${p.inicio} às ${p.fim}`).join(' e ') : T.fechado;
}
