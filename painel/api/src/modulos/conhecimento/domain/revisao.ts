export interface VinculoBase {
  baseId: string;
  revisaoId: string;
}

/** Por que um vínculo (base + revisão) não pode ser usado. Base de outra empresa aparece como inexistente. */
export type MotivoVinculoInvalido = 'BASE_INEXISTENTE' | 'BASE_ARQUIVADA' | 'REVISAO_INEXISTENTE' | 'REVISAO_DE_OUTRA_BASE';

export interface VinculoValidado extends VinculoBase {
  baseExiste: boolean;
  baseArquivada: boolean;
  /** A revisão existe na empresa e pertence a esta base. */
  revisaoPertenceABase: boolean;
  valido: boolean;
  motivo: MotivoVinculoInvalido | null;
}

export interface RevisaoResolvida {
  baseId: string;
  baseNome: string;
  revisaoId: string;
  numero: number;
  /** Modelo de embedding da revisão: o motor consulta com o mesmo modelo. */
  modeloEmbedding: string;
  baseArquivada: boolean;
  /** Revisão corrente da base, para sinalizar vínculo desatualizado. */
  revisaoAtualId: string | null;
  desatualizada: boolean;
}

/** O que o "Testar base" precisa saber da base: a revisão atual, o modelo de embedding dela e quantos itens estão em cada situação. */
export interface EstadoBaseParaTeste {
  baseId: string;
  arquivada: boolean;
  /** `null` = a base ainda não tem revisão (nenhum item foi adicionado). */
  revisaoAtualId: string | null;
  /** Modelo de embedding da revisão atual (`text-embedding-3-small`, `demo-hash-v1`); `null` sem revisão. */
  modeloEmbedding: string | null;
  /** Itens da revisão atual por situação. Só os `prontos` entram na busca. */
  itens: { prontos: number; processando: number; comErro: number };
}

/** Itens de um card (E3) que ainda não valem, por base: na fila ou processando, e com erro. */
export interface ItensNaoProntosDoCard {
  cardId: string;
  baseId: string;
  processando: number;
  comErro: number;
}

export type { CartaoSelecao } from './tipos';
