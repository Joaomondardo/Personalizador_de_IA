// Datas de calendário e instantes no fuso da empresa. Funções puras.

export const DIA_MS = 86_400_000;

// ---------- datas de calendário (texto AAAA-MM-DD, sem fuso) ----------

export const comoUtc = (data: string): number => Date.parse(`${data}T00:00:00Z`);
export const comoData = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
export const somarDias = (data: string, dias: number): string => comoData(comoUtc(data) + dias * DIA_MS);
export const diasEntre = (inicio: string, fim: string): number => Math.round((comoUtc(fim) - comoUtc(inicio)) / DIA_MS) + 1;

export function dataValida(texto: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(comoUtc(texto)) && comoData(comoUtc(texto)) === texto;
}

// ---------- instante no fuso da empresa ----------

/** Diferença do fuso para UTC, em ms, no instante dado. */
function deslocamento(instante: number, fuso: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(instante))
      .map((x) => [x.type, x.value]),
  );
  const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return local - Math.floor(instante / 1000) * 1000;
}

/** Instante em que o relógio da empresa marca `data` + `horaMs`. Duas passadas cobrem a troca de horário de verão. */
export function instanteLocal(data: string, horaMs: number, fuso: string): Date {
  const alvo = comoUtc(data) + horaMs;
  const primeira = alvo - deslocamento(alvo, fuso);
  return new Date(alvo - deslocamento(primeira, fuso));
}

export function agoraLocal(agora: Date, fuso: string): { data: string; horaMs: number } {
  const local = agora.getTime() + deslocamento(agora.getTime(), fuso);
  const data = comoData(local);
  return { data, horaMs: local - comoUtc(data) };
}
