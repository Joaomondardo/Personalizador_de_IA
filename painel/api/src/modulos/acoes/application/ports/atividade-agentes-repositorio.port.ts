import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { AgenteDaEmpresa, FonteAtividade, Medicao } from '../../domain/atividade-agentes';

export interface JanelaAtividade {
  de: Date;
  /** Exclusivo. */
  ate: Date;
  /** Só na demonstração (`MODO_DEMONSTRACAO`): conta também o que foi simulado. Em uso real, simulado e teste nunca entram. */
  comSimulados: boolean;
}

/** Só leitura e só contagens. Toda consulta filtra por `ctx.tenantId`, além do RLS. */
export interface AtividadeAgentesRepositorio {
  agentes(ctx: ContextoAcesso): Promise<AgenteDaEmpresa[]>;
  rastro(ctx: ContextoAcesso, agenteIds: string[], janela: JanelaAtividade): Promise<Medicao<'rastro'>>;
  acoes(ctx: ContextoAcesso, agenteIds: string[], janela: JanelaAtividade): Promise<Medicao<'acoes'>>;
  consumo(ctx: ContextoAcesso, agenteIds: string[], janela: JanelaAtividade): Promise<Medicao<'consumo'>>;
  /** Por quantos dias cada fonte fica guardada antes da limpeza automática. */
  diasDeGuarda(ctx: ContextoAcesso): Promise<Record<FonteAtividade, number>>;
}

export const ATIVIDADE_AGENTES_REPOSITORIO = Symbol('AtividadeAgentesRepositorio');
