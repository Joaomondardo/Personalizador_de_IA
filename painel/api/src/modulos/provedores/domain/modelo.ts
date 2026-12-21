// Modelo de IA de um provedor. Arquivo próprio para `provedor.ts` e `services/faixas.ts` o usarem sem um importar o outro em círculo.
export type CustoModelo = 'baixo' | 'medio' | 'alto';
export const CUSTOS_MODELO: readonly CustoModelo[] = ['baixo', 'medio', 'alto'];

export interface ModeloProvedor {
  id: string;
  nome: string;
  /** Modelo de raciocínio: aceita `esforco`. */
  raciocinio: boolean;
  esforcos: string[];
  /** Recomendado para formatar mensagens: só ordena o seletor do modelo de formatação (qualquer modelo do provedor serve). */
  formatacao: boolean;
  /**
   * Escolha simples do modelo (retorno do Luciano de 19/12): a Upp marca os modelos que a conta cliente vê como cartão. Ausente = não
   * oferece (o cliente só vê o modelo que o agente já usa e o recomendado pelo perfil).
   */
  oferecer?: boolean;
  /** Uma linha "bom para", escrita pela Upp. Vazia = o cartão não mostra a linha. */
  bomPara?: string;
  /** Faixa de custo escolhida pela Upp. `null` = sem faixa. */
  custo?: CustoModelo | null;
}
