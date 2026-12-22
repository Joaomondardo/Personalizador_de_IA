export const TIPOS_BASE = ['DOCUMENTOS', 'LINKS', 'FAQ', 'MISTA'] as const;
export type TipoBase = (typeof TIPOS_BASE)[number];

export type TipoItem = 'DOCUMENTO' | 'LINK' | 'FAQ';
export type StatusItem = 'PROCESSANDO' | 'PRONTO' | 'ERRO';
export type Disponibilidade = 'disponivel' | 'processando' | 'vazia' | 'arquivada';

/** Tipo do job de ingestão (docs/architecture.md, seção 8). Ingestão tem prioridade 5. */
export const JOB_PROCESSAR_ITEM = 'conhecimento.processar_item';
export const PRIORIDADE_INGESTAO = 5;
/** Igual ao máximo de tentativas da fila (arquitetura, seção 8); a fila não o reexporta pela Api. */
export const TENTATIVAS_MAXIMAS_JOB = 5;

export const MODELO_OPENAI = 'text-embedding-3-small';
export const MODELO_DEMONSTRACAO = 'demo-hash-v1';

// Leitura de imagem e PDF escaneado: textos aprovados pelo João em 21/12/2026. O cliente não tem a tela "Provedores", então nenhum texto o manda para lá.
export const MENSAGEM_VISAO_INDISPONIVEL = 'A leitura de imagens e de PDF escaneado não está disponível agora. Fale com a Upp.';
export const MENSAGEM_LIMITE_VISAO_ATINGIDO = 'O limite de leitura de imagens de hoje acabou. Tente de novo amanhã.';
export const MENSAGEM_VISAO_DESLIGADA = 'A leitura de imagens está desligada para a sua empresa. Fale com a Upp.';
/** PDF que não caberia nem num dia inteiro: "tente amanhã" seria mentira. */
export const mensagemPdfMaiorQueOLimite = (paginas: number, limite: number): string =>
  `Este PDF escaneado tem ${paginas} páginas, e o limite é de ${limite} ${limite === 1 ? 'página' : 'páginas'} por dia. Divida o arquivo em partes menores.`;
/** Ainda restam páginas hoje, mas menos do que o PDF tem. */
export const mensagemPdfNaoCabeHoje = (paginas: number): string =>
  `Este PDF escaneado tem ${paginas} páginas e não cabe no que resta do limite de hoje. Divida o arquivo em partes menores ou envie de novo amanhã.`;
/** Decisão do João (21/12/2026): leitura cortada é erro, para o agente não responder com documento incompleto. */
export const MENSAGEM_LEITURA_CORTADA = 'Este arquivo tem texto demais e a IA não conseguiu ler tudo. Divida o arquivo em partes menores e envie de novo.';
/** A leitura passou de VISAO_TIMEOUT_MS. */
export const MENSAGEM_LEITURA_DEMOROU = 'A leitura deste arquivo demorou demais. Divida o arquivo em partes menores e envie de novo.';
// Texto aprovado pelo João em 21/12: a conexão abriu e caiu antes de a resposta chegar inteira.
export const MENSAGEM_LEITURA_CAIU = 'A conexão com a IA caiu no meio da leitura deste arquivo. Envie o arquivo de novo.';
export const MENSAGEM_PDF_ILEGIVEL = 'Não foi possível ler este PDF. Ele pode estar corrompido ou protegido por senha.';
export const MENSAGEM_SEM_TEXTO = 'Não foi possível extrair texto deste arquivo.';
export const MENSAGEM_SEM_CHAVE = 'A Upp ainda não configurou a chave do provedor para processar documentos.';

export interface BaseConhecimento {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string;
  tipo: TipoBase;
  revisaoAtualId: string | null;
  arquivadaEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface ItemConhecimento {
  id: string;
  baseId: string;
  itemLogicoId: string;
  tipo: TipoItem;
  titulo: string;
  origem: string;
  pergunta: string;
  resposta: string;
  status: StatusItem;
  erro: string | null;
  tamanhoBytes: number;
  /** Card da base (E3) a que o item pertence; `null` = item livre. */
  cardId: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

/** Item com o texto já extraído (guardado depois da extração, para o reprocessamento não depender do arquivo). */
export interface ItemParaProcessar extends ItemConhecimento {
  tenantId: string;
  conteudo: string;
}

export interface NovoItem {
  baseId: string;
  itemLogicoId: string;
  tipo: TipoItem;
  titulo: string;
  origem?: string;
  pergunta?: string;
  resposta?: string;
  tamanhoBytes: number;
  cardId?: string | null;
}

export interface ResumoBase {
  id: string;
  nome: string;
  descricao: string;
  tipo: TipoBase;
  revisaoAtualId: string | null;
  numeroRevisao: number | null;
  quantidadeItens: number;
  itensProntos: number;
  itensProcessando: number;
  itensComErro: number;
  tamanhoBytes: number;
  disponibilidade: Disponibilidade;
  arquivadaEm: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface ContagemItens {
  total: number;
  prontos: number;
  processando: number;
  erros: number;
}

/**
 * `disponivel`: não arquivada e com pelo menos um item PRONTO. `processando`: ainda sem item pronto,
 * mas com item sendo processado. `vazia`: sem item ou só com itens em erro (nada utilizável).
 */
export function calcularDisponibilidade(arquivada: boolean, c: ContagemItens): Disponibilidade {
  if (arquivada) return 'arquivada';
  if (c.prontos > 0) return 'disponivel';
  if (c.processando > 0) return 'processando';
  return 'vazia';
}

export interface FiltroBases {
  busca?: string;
  tipo?: TipoBase;
  arquivadas: boolean;
}

export interface RevisaoHistorico {
  id: string;
  numero: number;
  resumo: string;
  autorId: string;
  /** Nome gravado na revisão (rótulo da conta ou "pessoa via Uppchannel"). Null nas revisões antigas sem usuário. */
  autorNome: string | null;
  modeloEmbedding: string;
  quantidadeItens: number;
  atual: boolean;
  criadoEm: Date;
}

export interface CartaoSelecao {
  baseId: string;
  nome: string;
  descricao: string;
  tipo: TipoBase;
  revisaoAtualId: string;
  numeroRevisao: number;
  quantidadeItens: number;
  itensProntos: number;
  tamanhoBytes: number;
  disponibilidade: Disponibilidade;
  atualizadoEm: Date;
}
