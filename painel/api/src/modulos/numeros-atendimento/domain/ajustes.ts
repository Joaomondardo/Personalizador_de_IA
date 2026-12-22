/** Chave de `settings` com os valores da Upp para os Gestores. Muda por SQL, sem reiniciar: é lida a cada coleta e a cada resposta. */
export const CHAVE_AJUSTES_NUMEROS = 'gestores.numeros';

export interface AjustesNumeros {
  intervaloColetaMinutos: number;
  desatualizadoMinutos: number;
  paradoMinutos: number;
  maxPaginasPorColeta: number;
}

/** Aprovados pelo João em 21/12/2026. "Só pelo robô" (com `botId`, sem `userId`) é regra do código, não ajuste. */
export const AJUSTES_PADRAO: Readonly<AjustesNumeros> = Object.freeze({
  intervaloColetaMinutos: 15,
  desatualizadoMinutos: 45,
  paradoMinutos: 30,
  maxPaginasPorColeta: 50,
});

/** Mínimo e máximo de cada valor. Com 4 páginas, os abertos, os 7 dias e a leitura diária ainda andam na mesma coleta. */
const LIMITES: Readonly<Record<keyof AjustesNumeros, readonly [number, number]>> = {
  intervaloColetaMinutos: [5, 1440],
  desatualizadoMinutos: [1, 10_080],
  paradoMinutos: [1, 10_080],
  maxPaginasPorColeta: [4, 500],
};

/** Valor cru do setting → ajustes. Cada valor ausente, não inteiro ou fora do limite cai no padrão, sem afetar os outros. */
export function normalizarAjustes(valor: unknown): AjustesNumeros {
  const cru = valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  const r = { ...AJUSTES_PADRAO };
  for (const chave of Object.keys(LIMITES) as Array<keyof AjustesNumeros>) {
    const n = cru[chave];
    const [minimo, maximo] = LIMITES[chave];
    if (typeof n === 'number' && Number.isInteger(n) && n >= minimo && n <= maximo) r[chave] = n;
  }
  return r;
}
