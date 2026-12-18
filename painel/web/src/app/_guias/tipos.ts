// Formato do conteudo estatico do guia por tarefa (DEV-368). So texto simples: serializavel do servidor para o cliente.

/** Quem le o guia. A busca nunca mistura os dois publicos. */
export type PublicoGuia = 'cliente' | 'upp';

/**
 * Entrada do guia por tarefa (DEV-368, GUI-1). Uma entrada = uma tarefa, sem blocos soltos.
 * As paginas e o Guia rapido usam este formato desde o GUI-2; o conteudo (tarefas.ts) e escrito por ultimo (GUI-3).
 */
export interface Tarefa {
  id: string;
  /** Em forma de pergunta, na voz de quem usa. */
  titulo: string;
  /** Palavras que a pessoa usaria e que nao estao no titulo. */
  sinonimos: string[];
  /** De 3 a 6, uma acao por passo. */
  passos: string[];
  /** Id da etapa a que a tarefa pertence (filtro do guia aberto no editor). */
  etapa: string;
  publico: PublicoGuia;
  /** Id da etapa que o link "ir para a etapa" abre. */
  irParaEtapa: string;
}
