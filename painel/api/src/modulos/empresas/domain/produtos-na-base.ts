/** Onde estão os produtos e serviços da empresa (DEV-363). Sem linha na tabela, ou `DESCARTADO`, vale o texto do cadastro (`ORIGEM` para quem lê de fora). */
export type EstadoProdutosNaBase = 'COPIADO' | 'CORTADO' | 'DESCARTADO';

export interface ProdutosNaBase {
  tenantId: string;
  estado: EstadoProdutosNaBase;
  baseId: string;
  itemLogicoId: string;
  revisaoId: string;
  hashOrigem: string;
  copiadoEm: Date | null;
  /** Sobe a cada gravação; quem grava com revisão velha é recusado. */
  revisao: number;
}

export interface GravacaoProdutosNaBase {
  estado: EstadoProdutosNaBase;
  baseId: string;
  itemLogicoId: string;
  revisaoId: string;
  hashOrigem: string;
  /** Qual das datas esta ação marca. */
  marcar: 'copiadoEm' | 'cortadoEm' | 'revertidoEm' | 'descartadoEm';
  /** Revisão da linha lida antes; `null` = não havia linha. */
  revisaoLida: number | null;
}
