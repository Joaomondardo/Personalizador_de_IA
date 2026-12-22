import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';

export interface HabilidadesEmUsoApi {
  /** Empresas com ao menos um agente não arquivado com a habilidade ligada, no rascunho ou na versão publicada. Só em escopo global (jobs). */
  empresasCom(ctx: ContextoAcesso, habilidade: string): Promise<string[]>;
}

export const HabilidadesEmUsoApi = Symbol('HabilidadesEmUsoApi');
