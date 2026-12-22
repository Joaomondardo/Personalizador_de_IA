import { agoraLocal, DIA_MS, instanteLocal, somarDias } from '../../../compartilhado/domain/calendario';
import { type HorarioEmpresa, momentoNoFuso } from '../../../compartilhado/domain/horario-empresa';

const MINUTO_MS = 60_000;
/** Além disto, qualquer limite de "parado" (até 1 dia) já foi passado: não vale percorrer anos de calendário. */
const MAXIMO_DIAS = 60;

const horaMs = (hora: string): number => (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3))) * MINUTO_MS;

/** Minutos entre dois instantes que caem dentro do horário de funcionamento. Sem horário cadastrado conta o tempo corrido. */
export function minutosDeFuncionamento(de: Date, ate: Date, horario: HorarioEmpresa | null, fuso: string): number {
  const inicio = Math.max(de.getTime(), ate.getTime() - MAXIMO_DIAS * DIA_MS);
  if (inicio >= ate.getTime()) return 0;
  if (!horario) return Math.floor((ate.getTime() - inicio) / MINUTO_MS);
  let total = 0;
  const ultimo = agoraLocal(ate, fuso).data;
  for (let dia = agoraLocal(new Date(inicio), fuso).data; dia <= ultimo; dia = somarDias(dia, 1)) {
    const { aberto, periodos } = horario.dias[momentoNoFuso(instanteLocal(dia, DIA_MS / 2, fuso), fuso).dia]!;
    for (const p of aberto ? periodos : []) {
      const abre = Math.max(instanteLocal(dia, horaMs(p.inicio), fuso).getTime(), inicio);
      const fecha = Math.min(instanteLocal(dia, horaMs(p.fim), fuso).getTime(), ate.getTime());
      if (fecha > abre) total += fecha - abre;
    }
  }
  return Math.floor(total / MINUTO_MS);
}
