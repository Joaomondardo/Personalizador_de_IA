// Valores da coleta que são da Upp (docs/especificacoes/gestores-leitura-dos-numeros.md, seção 5). PROPOSTA: padrões ainda sem o aceite do João.

/** Setting global (`settings`), lido a cada coleta e a cada resposta. Só a Upp muda, por SQL. */
export const CHAVE_CONFIGURACAO = 'gestores.numeros';

/** Quando um concluído conta como "atendido só pelo robô". */
export const DEFINICOES_SO_ROBO = ['robo_sem_atendente', 'sem_atendente'] as const;
export type DefinicaoSoRobo = (typeof DEFINICOES_SO_ROBO)[number];

export interface ConfiguracaoNumeros {
  intervaloColetaMinutos: number;
  /** Idade a partir da qual o número é apresentado como desatualizado. */
  desatualizadoMinutos: number;
  /** Aberto sem interação há mais do que isto, dentro do horário de funcionamento, conta como parado. */
  paradoMinutos: number;
  soRobo: DefinicaoSoRobo;
  maxPaginasPorColeta: number;
  /**
   * Status lidos como "não concluído", um filtro para cada. A sondagem viu `PENDING` e `IN_PROGRESS`; `STARTED` é aceito e veio vazio. Fica no
   * setting para a Upp corrigir sem nova versão, porque um valor que a API não conheça responde 500 e faz a coleta falhar.
   */
  statusAbertos: readonly string[];
}

export const CONFIGURACAO_PADRAO: Readonly<ConfiguracaoNumeros> = Object.freeze({
  intervaloColetaMinutos: 15,
  desatualizadoMinutos: 45,
  paradoMinutos: 30,
  soRobo: 'robo_sem_atendente',
  maxPaginasPorColeta: 50,
  statusAbertos: Object.freeze(['PENDING', 'STARTED', 'IN_PROGRESS']),
});

const DIA_EM_MINUTOS = 1440;
const inteiro = (v: unknown, min: number, max: number, padrao: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : padrao);

/** Valor cru do setting → configuração. Campo ausente ou inválido cai no padrão, sem afetar os outros. */
export function normalizarConfiguracao(valor: unknown): ConfiguracaoNumeros {
  const v = valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  const p = CONFIGURACAO_PADRAO;
  const status = v.statusAbertos;
  return {
    intervaloColetaMinutos: inteiro(v.intervaloColetaMinutos, 5, DIA_EM_MINUTOS, p.intervaloColetaMinutos),
    desatualizadoMinutos: inteiro(v.desatualizadoMinutos, 5, DIA_EM_MINUTOS, p.desatualizadoMinutos),
    paradoMinutos: inteiro(v.paradoMinutos, 1, DIA_EM_MINUTOS, p.paradoMinutos),
    soRobo: DEFINICOES_SO_ROBO.find((d) => d === v.soRobo) ?? p.soRobo,
    maxPaginasPorColeta: inteiro(v.maxPaginasPorColeta, 10, 500, p.maxPaginasPorColeta),
    statusAbertos:
      Array.isArray(status) && status.length > 0 && status.length <= 10 && status.every((s) => typeof s === 'string' && /^[A-Z_]{1,40}$/.test(s) && s !== 'COMPLETED')
        ? [...new Set(status as string[])]
        : p.statusAbertos,
  };
}
