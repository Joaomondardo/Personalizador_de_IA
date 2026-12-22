// Faixas do Modelo de IA (Frente F, G5 do Ruda): Econômica, Equilibrada e Avançada. A tabela é da Upp e vive no provedor
// (`faixas`): cada faixa aponta para um modelo e um raciocínio do provedor. Estas funções espelham as da API
// (painel/api/src/modulos/provedores/domain/services/faixas.ts, com testes de unidade lá).

export const FAIXAS = ['economica', 'equilibrada', 'avancada'] as const;
export type FaixaId = (typeof FAIXAS)[number];

export interface ConfigFaixa {
  modelo: string;
  esforco: string | null;
}

export type TabelaFaixas = Record<FaixaId, ConfigFaixa>;

export const FAIXA_PADRAO_RECOMENDADA: FaixaId = 'equilibrada';

/** Nomes que a conta cliente vê. O nome do modelo e o nível de raciocínio nunca aparecem para ela. */
export const ROTULO_FAIXA: Record<FaixaId, string> = { economica: 'Econômica', equilibrada: 'Equilibrada', avancada: 'Avançada' };

/** Texto aprovado pelo João em 21/12: símbolo de custo de cada faixa, como na esteira (passo 9). */
export const SIMBOLO_FAIXA: Record<FaixaId, string> = { economica: '$', equilibrada: '$$', avancada: '$$$' };

/** Texto aprovado pelo João em 21/12: uma linha para cada faixa. */
export const DESCRICAO_FAIXA: Record<FaixaId, string> = {
  economica: 'Menor custo. Boa para atendimentos simples e de muito volume.',
  equilibrada: 'Equilíbrio entre qualidade e custo. Serve para a maioria dos atendimentos.',
  avancada: 'Mais precisa, com custo maior. Para atendimentos que pedem mais cuidado.',
};

export function faixaDe(tabela: TabelaFaixas | null | undefined, modelo: string | null | undefined, esforco: string | null | undefined): FaixaId | null {
  if (!tabela || !modelo) return null;
  return FAIXAS.find((f) => tabela[f].modelo === modelo && (tabela[f].esforco ?? null) === (esforco ?? null)) ?? null;
}

export function configDaFaixa(tabela: TabelaFaixas | null | undefined, faixa: FaixaId): ConfigFaixa | null {
  return tabela ? { ...tabela[faixa] } : null;
}

/** Faixa do modelo + raciocínio padrão do perfil; sem padrão que bata com a tabela, Equilibrada. */
export function faixaRecomendada(tabela: TabelaFaixas | null | undefined, padraoIa: { modelo?: string | null; esforco?: string | null } | null | undefined): FaixaId {
  return faixaDe(tabela, padraoIa?.modelo, padraoIa?.esforco) ?? FAIXA_PADRAO_RECOMENDADA;
}

/** `true` se `a` custa menos que `b`. */
export function ehMaisBarata(a: FaixaId, b: FaixaId): boolean {
  return FAIXAS.indexOf(a) < FAIXAS.indexOf(b);
}
