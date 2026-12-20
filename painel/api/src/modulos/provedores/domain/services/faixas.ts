import type { ModeloProvedor } from '../provedor';

/** As 3 faixas do Modelo de IA, da mais barata para a mais cara. A ordem é o que define "mais barata que". */
export const FAIXAS = ['economica', 'equilibrada', 'avancada'] as const;
export type FaixaId = (typeof FAIXAS)[number];

/** Para onde a faixa aponta: um modelo do provedor e um nível de raciocínio (`null` se o modelo não tem raciocínio). */
export interface ConfigFaixa {
  modelo: string;
  esforco: string | null;
}

/** Tabela da Upp: guardada no provedor (`providers.faixas`), editada na tela do provedor, sem deploy. */
export type TabelaFaixas = Record<FaixaId, ConfigFaixa>;

export const FAIXA_PADRAO_RECOMENDADA: FaixaId = 'equilibrada';

export function ehFaixa(valor: unknown): valor is FaixaId {
  return typeof valor === 'string' && (FAIXAS as readonly string[]).includes(valor);
}

/** Lê o JSON do banco com tolerância: qualquer coisa fora do formato vira "sem tabela". */
export function lerTabelaFaixas(json: unknown): TabelaFaixas | null {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const bruto = json as Record<string, unknown>;
  const tabela: Partial<TabelaFaixas> = {};
  for (const faixa of FAIXAS) {
    const c = bruto[faixa];
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    const { modelo, esforco } = c as Record<string, unknown>;
    if (typeof modelo !== 'string' || !modelo) return null;
    tabela[faixa] = { modelo, esforco: typeof esforco === 'string' && esforco ? esforco : null };
  }
  return tabela as TabelaFaixas;
}

/** Modelo + raciocínio para a faixa, ou `null` se o provedor não tem tabela. */
export function configDaFaixa(tabela: TabelaFaixas | null | undefined, faixa: FaixaId): ConfigFaixa | null {
  return tabela ? { ...tabela[faixa] } : null;
}

/**
 * Faixa que bate com o modelo e o raciocínio dados, ou `null` (ex.: um agente que usa um modelo fora da tabela). Se duas faixas apontam
 * para a mesma combinação, vale a mais barata.
 */
export function faixaDe(tabela: TabelaFaixas | null | undefined, modelo: string | null | undefined, esforco: string | null | undefined): FaixaId | null {
  if (!tabela || !modelo) return null;
  return FAIXAS.find((f) => tabela[f].modelo === modelo && (tabela[f].esforco ?? null) === (esforco ?? null)) ?? null;
}

/**
 * Faixa recomendada de um perfil: a faixa do modelo + raciocínio dos valores padrão do perfil (`padroes.ia`); sem padrão que bata com a
 * tabela, Equilibrada.
 */
export function faixaRecomendada(tabela: TabelaFaixas | null | undefined, padroesIa: { modelo?: unknown; esforco?: unknown } | null | undefined): FaixaId {
  const modelo = typeof padroesIa?.modelo === 'string' ? padroesIa.modelo : null;
  const esforco = typeof padroesIa?.esforco === 'string' ? padroesIa.esforco : null;
  return faixaDe(tabela, modelo, esforco) ?? FAIXA_PADRAO_RECOMENDADA;
}

/** `true` se `a` custa menos que `b` (Econômica < Equilibrada < Avançada). */
export function ehMaisBarata(a: FaixaId, b: FaixaId): boolean {
  return FAIXAS.indexOf(a) < FAIXAS.indexOf(b);
}

/** Ids dos modelos que a tabela usa. */
export function modelosDaTabela(tabela: TabelaFaixas | null | undefined): string[] {
  return tabela ? [...new Set(FAIXAS.map((f) => tabela[f].modelo))] : [];
}

export interface ProblemaFaixa {
  faixa: FaixaId;
  mensagem: string;
}

/** Cada faixa tem de apontar para um modelo do provedor e para um raciocínio que esse modelo aceita (nulo se ele não tem raciocínio). */
export function validarTabelaFaixas(tabela: TabelaFaixas, modelos: ModeloProvedor[]): ProblemaFaixa[] {
  const problemas: ProblemaFaixa[] = [];
  for (const faixa of FAIXAS) {
    const { modelo, esforco } = tabela[faixa];
    const m = modelos.find((x) => x.id === modelo);
    if (!m) {
      problemas.push({ faixa, mensagem: 'Escolha um modelo cadastrado neste provedor.' });
    } else if (m.esforcos.length === 0) {
      if (esforco !== null) problemas.push({ faixa, mensagem: 'Este modelo não tem nível de raciocínio.' });
    } else if (esforco === null || !m.esforcos.includes(esforco)) {
      problemas.push({ faixa, mensagem: 'Escolha um nível de raciocínio que este modelo aceite.' });
    }
  }
  return problemas;
}
