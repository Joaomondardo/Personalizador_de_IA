import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { CodigoFalhaConsulta } from '../../domain/consulta-base';
import type { CodigoFalha, ModoExecucao } from '../../domain/execucao';

/** De onde vem a linha de `token_audits`. */
export type OrigemConsumo = 'agente' | 'teste_base';

/** Filtro das agregações. `origem` padrão `agente`: as linhas `teste_base` só entram quando pedidas, nunca somadas em silêncio. */
export interface FiltroConsumoBanco {
  de: string;
  ate: string;
  agenteId?: string;
  origem?: OrigemConsumo;
}

/** Consumo de uma execução. Nunca carrega texto de mensagem ou resposta. */
export interface NovoTokenAudit {
  tenantId: string;
  /** `null` só na origem `teste_base` (consulta à base, sem agente). */
  agenteId: string | null;
  snapshotId: string | null;
  /** Padrão `agente`. `teste_base` = Testar base: grava `modo = TESTE`, com `baseId`, e nunca entra no consumo de produção nem do teste do agente. */
  origem?: OrigemConsumo;
  baseId?: string | null;
  /** Pergunta de "Testar base" feita pela equipe Upp: conta na cota dela, não na do cliente. */
  daUpp?: boolean;
  modo: ModoExecucao;
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  /** Parte de `tokensEntrada` lida do cache de prefixo do provedor (coluna `tokens_entrada_cache`, padrão 0). */
  tokensEntradaCache?: number;
  chamadasModelo: number;
  duracaoMs: number;
  status: 'ok' | 'falha';
  codigoFalha: CodigoFalha | CodigoFalhaConsulta | null;
  demonstracao: boolean;
  requestId: string;
}

export interface TokenAuditRepositorio {
  /** Só inserção: a tabela é imutável (trigger no banco). */
  registrar(ctx: ContextoAcesso, registro: NovoTokenAudit, t?: TransacaoCtx): Promise<void>;
  /** Perguntas do Testar base na empresa desde 00:00 de hoje (America/Sao_Paulo), inclusive falhas: base da cota diária. Conta só as do lado de quem pede: as da equipe Upp ou as do cliente. */
  contarTesteDeBaseHoje(ctx: ContextoAcesso, tenantId: string): Promise<number>;
}

export const TOKEN_AUDIT_REPOSITORIO = Symbol('TokenAuditRepositorio');
