import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { MensagemTeste } from '../../domain/teste';

/**
 * Mensagens do chat de teste, por sessão (`test_messages`, só inserção). Sobrevivem ao reinício da API. Texto de
 * teste é dado do cliente: nunca vai para log nem para auditoria. Toda consulta filtra pela empresa do contexto.
 */
export interface ArmazemMensagens {
  /** Mensagens da sessão em ordem de gravação (as últimas 400). Vazio se a sessão não é da empresa do contexto. */
  listar(ctx: ContextoAcesso, sessaoId: string, t?: TransacaoCtx): Promise<MensagemTeste[]>;
  adicionar(ctx: ContextoAcesso, sessaoId: string, mensagem: MensagemTeste, t?: TransacaoCtx): Promise<void>;
  /**
   * Grava a mensagem do USUÁRIO só se o lado de quem testa (cliente ou equipe Upp) ainda não usou `limiteDiario` mensagens hoje nesta
   * empresa (dia de America/Sao_Paulo, contadas em `test_messages` com `papel = 'usuario'`; o lado é `test_sessions.da_upp`). Contagem e inserção na mesma transação, sob trava por empresa:
   * mensagens simultâneas nunca passam da cota. Devolve `registrada = false` (nada gravado) quando a cota acabou.
   */
  adicionarNaCota(ctx: ContextoAcesso, sessaoId: string, mensagem: MensagemTeste, limiteDiario: number, t: TransacaoCtx): Promise<{ registrada: boolean; usadas: number }>;
}

export const ARMAZEM_MENSAGENS = Symbol('ArmazemMensagens');
