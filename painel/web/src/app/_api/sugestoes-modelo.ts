import type { CustoModelo } from './provedores';

/**
 * PROPOSTA (aguarda aprovação do João): texto "bom para" e faixa de custo sugeridos para os modelos medidos na régua do motor
 * (relatório 03b, docs/regua/relatorios/03b-fato-da-empresa.md, PR #13). Nada aqui é inventado: cada número vem da medição
 * (150 conversas por configuração; "acertou" = conversas aprovadas; custo = US$ por conversa certa, mediana entre os níveis de raciocínio).
 * A faixa: baixo até US$ 0,0005; médio de US$ 0,0005 a US$ 0,0025; alto acima disso. A Upp decide se usa, e pode escrever outro texto.
 */
export const SUGESTOES_DE_MODELO: Record<string, { bomPara: string; custo: CustoModelo }> = {
  'gpt-6.2-sol': { bomPara: 'Acertou 99% das conversas de teste. Para quando a precisão importa mais que o custo.', custo: 'alto' },
  'gpt-6-luna': { bomPara: 'Acertou 98% das conversas de teste, com o menor custo.', custo: 'baixo' },
  'gpt-5.6-luna': { bomPara: 'Acertou 97% das conversas de teste, com custo baixo.', custo: 'baixo' },
  'gpt-6.1-terra': { bomPara: 'Acertou 88% das conversas de teste e errou mais fatos sobre a empresa.', custo: 'medio' },
};
