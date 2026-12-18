import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { MotivoConversaEncerrada } from '../../domain/atendimento';

export interface ChaveConversaEncerrada {
  agenteId: string;
  canalTipo: string;
  conversaId: string;
}

/** Guarda de conversa encerrada pelo agente (`conversas_encerradas`). Sem dado pessoal: só ids, tipo de canal, motivo e instante. */
export interface ConversasEncerradasRepositorio {
  /** Uma linha por conversa: encerrar de novo só renova o instante e o motivo. */
  registrar(ctx: ContextoAcesso, chave: ChaveConversaEncerrada, motivo: MotivoConversaEncerrada): Promise<void>;
  /** Existe encerramento desta conversa (da empresa do contexto) feito depois de `desde`? */
  encerradaDesde(ctx: ContextoAcesso, chave: ChaveConversaEncerrada, desde: Date): Promise<boolean>;
  /** Apaga as linhas encerradas antes de `antesDe` (todas as empresas no escopo de sistema). Devolve quantas. */
  apagarAnterioresA(ctx: ContextoAcesso, antesDe: Date): Promise<number>;
}
export const CONVERSAS_ENCERRADAS_REPOSITORIO = Symbol('CONVERSAS_ENCERRADAS_REPOSITORIO');
