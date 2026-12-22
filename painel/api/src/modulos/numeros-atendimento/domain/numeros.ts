/** Números do atendimento copiados do Uppchannel (PR D4). Só agregados: nada aqui identifica contato. */

export type SituacaoColeta = 'ok' | 'parcial' | 'falhou' | 'token_invalido';

/** Como agrupar. `equipe`, `atendente` e `canal` são ids do Uppchannel; vazio = atendimento sem equipe, sem atendente ou sem canal. */
export type DimensaoFoto = 'equipe' | 'atendente' | 'canal';
export type DimensaoPeriodo = DimensaoFoto | 'dia' | 'origem' | 'tipo';

/** Lista ausente = todos. Lista vazia = nenhum. */
export interface FiltroNumeros {
  equipes?: readonly string[];
  atendentes?: readonly string[];
  canais?: readonly string[];
}

export interface ContagemFoto {
  /** Situação PENDING, IN_PROGRESS ou STARTED. */
  abertos: number;
  /** Situação PENDING. */
  esperando: number;
  /** Abertos sem interação há mais do que o limite da Upp, contado só no horário de funcionamento. */
  parados: number;
  naoLidas: number;
}

export interface ContagemPeriodo {
  /** Criados no período. */
  recebidos: number;
  /** Terminados (com `endAt`) no período, mesmo que criados antes. */
  concluidos: number;
  /** Concluídos com robô e sem atendente. */
  concluidosSoRobo: number;
  /** Criados no período e ainda não terminados, numa situação que o painel não conhece. */
  outros: number;
  /** Soma em segundos e em quantos foi medido. Média = soma ÷ medidos; com `medidos` zero não há média. */
  tempoAtendimento: MedidaTempo;
  /** O Uppchannel preenche em poucos atendimentos: diga sempre em quantos foi medido. */
  primeiraResposta: MedidaTempo;
}

export interface MedidaTempo {
  somaSegundos: number;
  medidos: number;
}

/** Só as chaves pedidas em `agruparPor`. */
export type ChaveFoto = Partial<Record<DimensaoFoto, string>>;
export type ChavePeriodo = Partial<Record<DimensaoPeriodo, string>>;

export interface UltimaColeta {
  situacao: SituacaoColeta;
  /** Código curto quando não é `ok`: `token_invalido`, `limite_paginas`, `tempo_esgotado`, `sem_resposta`, `http_<n>`, `filtro_ignorado`, `ordem_inesperada`, `formato_inesperado`. */
  motivo: string | null;
  iniciadaEm: Date;
  terminadaEm: Date;
}

/** Idade de um conjunto de números. `coletadoEm` nulo = nunca houve leitura completa (`sem_coleta`). */
export interface Frescor {
  coletadoEm: Date | null;
  /** Mais velho do que o limite da Upp (padrão 45 minutos). Falso quando nunca houve coleta. */
  desatualizado: boolean;
}

export interface EstadoDosNumeros {
  /** Da foto do atendimento agora. */
  foto: Frescor;
  /** Dos números por dia. */
  periodo: Frescor;
  ultimaColeta: UltimaColeta | null;
  /** A última coleta foi recusada pelo Uppchannel (401 ou 403). Os últimos números continuam valendo. */
  tokenInvalido: boolean;
  /** Dia mais antigo com número (`AAAA-MM-DD`); nulo sem nenhum. */
  dadosDesde: string | null;
}

/** O que o Uppchannel não entrega, ou entrega numa unidade desconhecida. O agente diz que não tem; nunca estima. */
export const INDICADORES_INDISPONIVEIS = ['tempo_de_espera', 'janela_perto_de_fechar', 'satisfacao', 'transferencias_entre_pessoas', 'reaberturas', 'abandonos'] as const;
export type IndicadorIndisponivel = (typeof INDICADORES_INDISPONIVEIS)[number];
