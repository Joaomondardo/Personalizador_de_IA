// Formato do conteudo estatico do guia por tarefa (DEV-368). So texto simples: serializavel do servidor para o cliente.
//
// 21/12 (Ruda): o guia do cliente segue o "Guia funcional" do Mateus (docs/referencia/guia-funcional-cliente-2026-12-21.pdf), fiel ao
// documento. Cada pagina do documento e uma tarefa, com blocos na ordem da pagina: texto, captura de tela, passos, tabela, destaque e
// sumario. Isso substitui a regra antiga "so passos, sem blocos" (formato-guia.md, secao 1). A busca continua por tarefa e leva ao trecho.

/** Quem le o guia. A busca nunca mistura os dois publicos. */
export type PublicoGuia = 'cliente' | 'upp';

/**
 * Texto de um bloco. `**assim**` vira negrito (nomes de tela, botao e campo, como no documento) e `[tarefa 3](criar-agente)` vira link
 * para outra tarefa do mesmo guia (substitui o "pagina N" do documento). Nada mais e marcacao: `{{nome}}` fica como esta.
 */
export type TextoGuia = string;

/** Subtitulo de secao, quando a secao abre com texto ou imagem antes dos passos. */
export interface BlocoSubtitulo {
  tipo: 'subtitulo';
  texto: string;
}

/** Paragrafo. */
export interface BlocoTexto {
  tipo: 'texto';
  texto: TextoGuia;
}

/** Captura de tela do painel. `arquivo` e o nome do .jpg em `_guias/imagens` (sem a extensao); `descricao` e o texto alternativo. */
export interface BlocoImagem {
  tipo: 'imagem';
  arquivo: string;
  descricao: string;
  /** A linha abaixo da captura, como no documento. */
  legenda?: TextoGuia;
}

/** Passos numerados, com o subtitulo da secao (sem ele, os passos continuam a secao aberta por um `subtitulo`). De 1 a 6 passos. */
export interface BlocoPassos {
  tipo: 'passos';
  titulo?: string;
  passos: TextoGuia[];
}

/** Tabela de duas colunas, com o subtitulo da secao (opcional). Cada linha tem uma celula por coluna. */
export interface BlocoTabela {
  tipo: 'tabela';
  titulo?: string;
  colunas: [string, string];
  linhas: Array<[TextoGuia, TextoGuia]>;
}

/** Quadro de destaque (verde no documento): titulo e texto, ou titulo e passos numerados. */
export interface BlocoDestaque {
  tipo: 'destaque';
  titulo: string;
  texto?: TextoGuia;
  passos?: TextoGuia[];
}

/** Sumario por tarefa: "Quero..." leva a tarefa (o link substitui a coluna "Pagina" do documento). */
export interface BlocoSumario {
  tipo: 'sumario';
  titulo: string;
  texto?: TextoGuia;
  colunas: [string, string];
  itens: Array<{ quero: string; onde: string; tarefa: string }>;
}

export type BlocoGuia = BlocoSubtitulo | BlocoTexto | BlocoImagem | BlocoPassos | BlocoTabela | BlocoDestaque | BlocoSumario;

/** Entrada do guia por tarefa (DEV-368). Uma entrada = uma tarefa (uma pagina do documento). */
export interface Tarefa {
  id: string;
  /** Linha acima do titulo ("Agentes de IA / Objetivo" no documento). Sem ela (guia da Upp), a tela nao mostra a linha nem o numero. */
  capitulo?: string;
  /** Titulo da pagina: o que a pessoa quer fazer. */
  titulo: string;
  /** Palavras que a pessoa usaria e que nao estao no titulo. */
  sinonimos: string[];
  /** O conteudo da pagina, na ordem do documento. Pelo menos um bloco. */
  blocos: BlocoGuia[];
  /** Etapa do editor a que a tarefa pertence (filtro do Guia rapido e "Etapa:" na pagina). Sem etapa: tarefa geral (lista, publicacao). */
  etapa?: string;
  /** Outras etapas em que a tarefa tambem aparece no Guia rapido (ex.: a tarefa de transferência aparece em Regras, Habilidades e Horário). */
  etapasRelacionadas?: string[];
  publico: PublicoGuia;
  /** Etapa que o botao "Ir para" abre no editor. Sem ela, nao ha botao. */
  irParaEtapa?: string;
}
