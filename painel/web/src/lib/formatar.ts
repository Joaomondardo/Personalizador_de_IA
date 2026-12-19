// Formatadores de exibição (pt-BR). Valor ausente vira "Não informado", nunca um traço solto.

export const NAO_INFORMADO = 'Não informado';

export function formatarBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return NAO_INFORMADO;
  if (bytes < 1024) return `${bytes} B`;
  const unidades = ['KB', 'MB', 'GB'];
  let valor = bytes / 1024;
  let i = 0;
  while (valor >= 1024 && i < unidades.length - 1) {
    valor /= 1024;
    i += 1;
  }
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: valor < 10 ? 1 : 0 })} ${unidades[i]}`;
}

const DATA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const DATA_HORA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function formatarData(iso: string | null | undefined): string {
  if (!iso) return NAO_INFORMADO;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? NAO_INFORMADO : DATA.format(d);
}

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return NAO_INFORMADO;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? NAO_INFORMADO : DATA_HORA.format(d);
}

/** Texto vazio vira "Não informado". */
export function ouNaoInformado(v: string | null | undefined): string {
  return v && v.trim() ? v : NAO_INFORMADO;
}

const NUMERO = new Intl.NumberFormat('pt-BR');

/** Número inteiro com ponto de milhar (pt-BR). Um formatador só, criado uma vez. */
export function milhar(v: number): string {
  return NUMERO.format(v);
}

/**
 * Tamanho em code points (um emoji vale 1). A API só conta assim nos textos de limite fixo (`objetivo.descricao`, saudação e encerramento)
 * (depois do `trim`); nos demais campos ela usa `String.length` (um emoji vale 2), então os outros contadores ficam com `.length`.
 */
export function tamanhoTexto(texto: string): number {
  return Array.from(texto).length;
}
