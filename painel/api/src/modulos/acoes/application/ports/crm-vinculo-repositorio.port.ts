import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

/** Chave do vínculo: uma conversa de um agente tem no máximo um card. `simulado` separa o que o teste e a demonstração criaram do que é real. */
export interface ChaveVinculoCrm {
  tenantId: string;
  agenteId: string;
  conversaId: string;
  simulado: boolean;
}

/** Card do CRM ligado à conversa. Ids do canal, nenhum dado pessoal além do id do contato (que não vai a log). */
export interface CardVinculado {
  cardId: string;
  painelId: string;
  contatoId: string | null;
}

export interface CrmVinculoRepositorio {
  obter(ctx: ContextoAcesso, chave: ChaveVinculoCrm): Promise<CardVinculado | null>;
  /** Só inserção. `false` = a conversa já tinha vínculo (nada foi gravado), por exemplo por uma execução concorrente. */
  gravar(ctx: ContextoAcesso, chave: ChaveVinculoCrm, card: CardVinculado): Promise<boolean>;
}

export const CRM_VINCULO_REPOSITORIO = Symbol('CRM_VINCULO_REPOSITORIO');
