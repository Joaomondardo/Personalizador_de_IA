import type { EventoDominio } from '../../../../compartilhado/domain/evento';

export const EVENTO_BASE_REVISADA = 'conhecimento.base_revisada';

export type MotivoRevisao = 'ITEM_ADICIONADO' | 'ITEM_EDITADO' | 'ITEM_ARQUIVADO' | 'BASE_ARQUIVADA' | 'BASE_RESTAURADA';

export interface DadosBaseRevisada {
  tenantId: string;
  baseId: string;
  /** Revisão corrente; `null` quando a base foi arquivada (o agente deve sinalizar a remoção). */
  revisaoId: string | null;
  /** Número da revisão corrente (`null` se a base nunca teve revisão). */
  numero: number | null;
  motivo: MotivoRevisao;
  /** A base está arquivada depois deste evento. */
  arquivada: boolean;
}

/**
 * Uma base ganhou nova revisão, foi arquivada ou restaurada. O módulo `agentes` escuta, atualiza o
 * rascunho dos agentes vinculados e os sinaliza. Emitido só depois do commit.
 */
export function eventoBaseRevisada(d: DadosBaseRevisada): EventoDominio {
  return { nome: EVENTO_BASE_REVISADA, tenantId: d.tenantId, dados: { ...d } };
}
