// Formato do conteudo estatico dos guias. So texto simples: serializavel do servidor para o cliente.
export type BlocoGuia =
  | { t: 'p'; texto: string }
  | { t: 'titulo'; texto: string }
  | { t: 'passos'; itens: string[] }
  | { t: 'lista'; itens: string[] }
  | { t: 'aviso'; tom: 'info' | 'warning'; texto: string };

export interface Guia {
  id: string;
  titulo: string;
  resumo: string;
  blocos: BlocoGuia[];
}

/** Quem le o guia. A busca nunca mistura os dois publicos. */
export type PublicoGuia = 'cliente' | 'upp';

/**
 * Entrada do guia por tarefa (DEV-368, GUI-1). Uma entrada = uma tarefa, sem blocos soltos.
 * O conteudo dos guias ainda esta no formato `Guia`; a troca para `Tarefa` vem com as paginas (GUI-2) e com o conteudo, escrito por ultimo.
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
