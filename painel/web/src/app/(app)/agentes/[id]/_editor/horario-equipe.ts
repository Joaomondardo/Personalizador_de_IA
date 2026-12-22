// Horário da equipe humana (PASSO 2 de 21/12): regras da tela. As mesmas da API (compartilhado/domain/horario.ts); quem decide é a API.
import type { FaixaEquipe } from '../../../../_api/agentes';

/** Ordem de exibição: segunda a domingo. O número é o dia como a API guarda (0 = domingo). */
export const DIAS_DA_EQUIPE: ReadonlyArray<{ dia: number; nome: string }> = [
  { dia: 1, nome: 'Segunda-feira' },
  { dia: 2, nome: 'Terça-feira' },
  { dia: 3, nome: 'Quarta-feira' },
  { dia: 4, nome: 'Quinta-feira' },
  { dia: 5, nome: 'Sexta-feira' },
  { dia: 6, nome: 'Sábado' },
  { dia: 0, nome: 'Domingo' },
];

/** Aprovada pelo João em 21/12: faixa sugerida ao adicionar a primeira faixa de um dia. */
export const FAIXA_PADRAO = { inicio: '08:00', fim: '18:00' } as const;

export const minutosDe = (hhmm: string): number => {
  const [h = '0', m = '0'] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
};
const hhmm = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Faixa sugerida para um dia que já tem faixas: começa uma hora depois do fim da última, dura 4 horas (ou até 24:00). */
export function proximaFaixa(doDia: readonly FaixaEquipe[]): { inicio: string; fim: string } {
  if (doDia.length === 0) return { ...FAIXA_PADRAO };
  const ultimoFim = Math.max(...doDia.map((f) => minutosDe(f.fim)));
  const inicio = Math.min(ultimoFim + 60, 23 * 60 + 45);
  const fim = Math.min(inicio + 4 * 60, 24 * 60);
  return { inicio: hhmm(inicio), fim: fim <= inicio ? '24:00' : hhmm(fim) };
}

/** Copia as faixas de um dia para os dias escolhidos, no lugar das que eles tinham. Os outros dias ficam como estão. */
export function copiarFaixas(faixas: readonly FaixaEquipe[], origem: number, destinos: readonly number[]): FaixaEquipe[] {
  const alvos = destinos.filter((d) => d !== origem);
  const doDia = faixas.filter((f) => f.dia === origem);
  return [...faixas.filter((f) => !alvos.includes(f.dia)), ...alvos.flatMap((dia) => doDia.map((f) => ({ ...f, dia })))];
}

const FORMATO = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DIA_PELA_SIGLA: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** A equipe está atendendo em `agora` (hora de Brasília)? Faixa vale de [início, fim). */
export function equipeDentroDoHorario(faixas: readonly FaixaEquipe[], agora: Date): boolean {
  const p = Object.fromEntries(FORMATO.formatToParts(agora).map((x) => [x.type, x.value]));
  const dia = DIA_PELA_SIGLA[p.weekday ?? ''] ?? 0;
  const minutos = Number(p.hour) * 60 + Number(p.minute);
  return faixas.some((f) => f.dia === dia && minutosDe(f.inicio) <= minutos && minutos < minutosDe(f.fim));
}

const FORMATO_LOCAL = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** ISO (ou nulo) para "AAAA-MM-DDTHH:MM" em Brasília, o formato do campo de data e hora do chat de teste. */
export function brasiliaLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : FORMATO_LOCAL.format(d).replace(' ', 'T');
}

/** "AAAA-MM-DDTHH:MM" em Brasília para o instante em ISO com deslocamento. Brasília não tem horário de verão desde 2019 (sempre -03:00). */
export function instanteDeBrasilia(local: string): string {
  return `${local}:00-03:00`;
}
