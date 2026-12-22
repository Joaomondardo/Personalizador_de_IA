import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroAplicacao } from '../../../../compartilhado/domain/erros';
import type { TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import type { AgentesRepositorio } from '../ports/agentes-repositorio.port';

/**
 * Quem publica ou restaura diz qual revisão do rascunho a tela está mostrando. Se outra aba ou pessoa gravou depois, recusa (409) antes de
 * mudar qualquer coisa. Chamar DENTRO da transação, com a linha do agente já bloqueada: sem a trava, o rascunho poderia mudar entre a
 * conferência e a gravação. Devolve a revisão atual.
 */
export async function exigirRevisaoDaTela(
  repo: Pick<AgentesRepositorio, 'contarRevisoesRascunho'>,
  ctx: ContextoAcesso,
  agenteId: string,
  revisaoBase: number,
  // PROPOSTA (aguarda aprovação do João): o texto de "restaurar" repete o de "publicar", que já existia.
  acao: 'publicar' | 'restaurar',
  t?: TransacaoCtx,
): Promise<number> {
  const revisaoAtual = await repo.contarRevisoesRascunho(ctx, agenteId, t);
  if (revisaoBase !== revisaoAtual) {
    throw new ErroAplicacao('RASCUNHO_DESATUALIZADO', `Este agente foi alterado por outra pessoa ou em outra aba. Atualize a tela para ver a versão mais recente antes de ${acao}.`, 409, { revisaoAtual });
  }
  return revisaoAtual;
}
