import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { EntradaTeste, EstadoTeste, ResultadoMensagemTeste, SessaoTeste } from '../../domain/teste';

export type { EntradaTeste, EstadoTeste, ResultadoMensagemTeste, SessaoTeste } from '../../domain/teste';

export interface TesteApi {
  /** Estado do chat de teste do usuário neste agente (sessão aberta, mensagens, pendências). */
  obterEstado(ctx: ContextoAcesso, agenteId: string): Promise<EstadoTeste>;
  /**
   * Compila o rascunho, grava o snapshot e executa o motor (modo teste) na própria chamada: responde 200 com a
   * resposta completa (contrato do painel-web). Nunca repete a execução em falha.
   */
  enviarMensagem(ctx: ContextoAcesso, agenteId: string, entrada: EntradaTeste): Promise<ResultadoMensagemTeste>;
  /** Encerra a sessão; a próxima mensagem abre outra (memória limpa). */
  reiniciar(ctx: ContextoAcesso, agenteId: string): Promise<SessaoTeste>;
}

export const TesteApi = Symbol('TesteApi');
