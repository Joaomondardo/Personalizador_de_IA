/**
 * Prazos de retenção (P8, decisão do dono do produto, 15/12/2026). Desenho: docs/arquitetura/rastro-conversas-e-retencao.md.
 * Prazos confirmados pelo jurídico (LGPD), informado pelo dono em 15/12/2026: o rastro guarda dado pessoal de contato.
 */

/** Chave do setting global (`settings`) com os prazos em dias. Muda por SQL, sem reiniciar: é lido a cada varredura. */
export const CHAVE_RETENCAO_DIAS = 'retencao.dias';

export type CategoriaRetencao = 'rastro' | 'testeMensagens' | 'consumo' | 'consumoVisao' | 'acoes' | 'auditoria' | 'checagensConflito' | 'numerosAtendimento' | 'coletasAtendimento';

export type TabelaExpurgo =
  | 'execution_traces'
  | 'test_messages'
  | 'token_audits'
  | 'vision_usages'
  | 'action_logs'
  | 'audit_logs'
  | 'checagens_conflito'
  | 'service_metrics_daily'
  | 'service_metrics_collections';

export type PrazosRetencao = Readonly<Record<CategoriaRetencao, number>>;

/** Ordem da varredura: o dado pessoal (rastro, mensagens de teste) primeiro. */
export const CATEGORIAS_RETENCAO: readonly CategoriaRetencao[] = [
  'rastro',
  'testeMensagens',
  'consumo',
  'consumoVisao',
  'acoes',
  'auditoria',
  'checagensConflito',
  'numerosAtendimento',
  'coletasAtendimento',
];

/** Padrão do produto; vale sem a linha no banco e para valor inválido. Igual ao valor semeado pela migração 0035. */
export const PRAZOS_PADRAO: PrazosRetencao = Object.freeze({
  rastro: 90,
  testeMensagens: 30,
  consumo: 365,
  consumoVisao: 365,
  acoes: 365,
  auditoria: 365,
  // Checagem de conflito das regras (DEV-364, decisão do João, 21/12): a frase da IA sai junto, em 90 dias. Migração 0014.
  checagensConflito: 90,
  // Números do atendimento (Gestores, D4). PROPOSTA: 400 dias permitem comparar com o mesmo mês do ano anterior. Migração 0021.
  numerosAtendimento: 400,
  coletasAtendimento: 30,
});

export const TABELA_DA_CATEGORIA: Readonly<Record<CategoriaRetencao, TabelaExpurgo>> = Object.freeze({
  rastro: 'execution_traces',
  testeMensagens: 'test_messages',
  consumo: 'token_audits',
  consumoVisao: 'vision_usages',
  acoes: 'action_logs',
  auditoria: 'audit_logs',
  checagensConflito: 'checagens_conflito',
  numerosAtendimento: 'service_metrics_daily',
  coletasAtendimento: 'service_metrics_collections',
});

/**
 * Pisos em dias. Quem manda é a função SQL `expurgar_vencidos` (migrações 0035 e 0043): prazo menor vale o piso lá dentro, então um
 * setting errado ou um bug aqui nunca apaga o recente. Esta cópia só documenta e é testada; mudar aqui não muda o banco.
 */
export const PISO_DIAS: Readonly<Record<TabelaExpurgo, number>> = Object.freeze({
  execution_traces: 7,
  test_messages: 7,
  token_audits: 90,
  vision_usages: 90,
  action_logs: 90,
  audit_logs: 180,
  checagens_conflito: 90,
  // Mês atual com o mês anterior para comparar.
  service_metrics_daily: 62,
  service_metrics_collections: 7,
});

export const PRAZO_MINIMO_DIAS = 1;
export const PRAZO_MAXIMO_DIAS = 3650;

/** Linhas por chamada da função (ela aceita até 10.000): cada lote é uma transação curta. */
export const LOTE_EXPURGO = 5000;
/** Teto de lotes por tabela numa varredura: um acúmulo grande (primeira execução) é apagado aos poucos, hora a hora. */
export const MAX_LOTES_POR_VARREDURA = 20;
export const INTERVALO_EXPURGO_MS = 60 * 60_000;

function prazoValido(valor: unknown): number | null {
  const n = typeof valor === 'number' ? valor : typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : NaN;
  return Number.isInteger(n) && n >= PRAZO_MINIMO_DIAS && n <= PRAZO_MAXIMO_DIAS ? n : null;
}

/** Valor cru do setting → prazos. Cada categoria ausente, não inteira ou fora de 1..3650 cai no padrão, sem afetar as outras. */
export function normalizarPrazos(valor: unknown): PrazosRetencao {
  const cru = valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  const prazos = {} as Record<CategoriaRetencao, number>;
  for (const c of CATEGORIAS_RETENCAO) prazos[c] = prazoValido(cru[c]) ?? PRAZOS_PADRAO[c];
  return Object.freeze(prazos);
}

/** Prazo que o banco de fato aplica (espelho do `greatest(dias, piso)` da função SQL). */
export function diasEfetivos(tabela: TabelaExpurgo, dias: number): number {
  return Math.max(dias, PISO_DIAS[tabela]);
}
