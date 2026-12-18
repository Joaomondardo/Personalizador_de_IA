import type { ItemConhecimento, ResumoBase, RevisaoHistorico } from '../../domain/tipos';

export interface DetalheBase extends ResumoBase {
  /** Itens da revisão atual, com status e erro. */
  itens: ItemConhecimento[];
}

export interface RevisaoCriada {
  id: string;
  numero: number;
}

export interface ResultadoItem {
  item: ItemConhecimento;
  revisao: RevisaoCriada;
}

/** O nome do autor vem gravado na própria revisão (`autor_nome`): o histórico não depende do módulo acesso. */
export type RevisaoComAutor = RevisaoHistorico;
