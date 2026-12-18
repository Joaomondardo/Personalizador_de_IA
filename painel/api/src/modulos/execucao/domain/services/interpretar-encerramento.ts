import type { AcaoExecutada, EncerramentoExecucao } from '../execucao';

export const ACAO_TRANSFERIR = 'transferir_atendimento';
export const ACAO_CONCLUIR = 'concluir_atendimento';

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * O motor marca a ação como não confirmada de duas formas (ferramentas.py e gateway_http.py):
 * "Ação não confirmada: ..." e "... a ação não foi confirmada.". Casa as duas.
 */
export function ehNaoConfirmada(detalhe: string): boolean {
  return /\bnao (foi )?confirmad[ao]\b/.test(semAcento(detalhe));
}

/**
 * Prioridade: transferência com sucesso, depois conclusão com sucesso, depois falha após a despedida, depois "não confirmado".
 * Falha clara de uma ação de encerramento (recusa do gateway) não encerra nada: devolve `null`.
 */
export function interpretarEncerramento(acoes: readonly AcaoExecutada[]): EncerramentoExecucao | null {
  const encerramentos = acoes.filter((a) => a.acao === ACAO_TRANSFERIR || a.acao === ACAO_CONCLUIR);
  if (encerramentos.some((a) => a.acao === ACAO_TRANSFERIR && a.sucesso)) return 'transferido';
  if (encerramentos.some((a) => a.acao === ACAO_CONCLUIR && a.sucesso)) return 'concluido';
  if (encerramentos.some((a) => !a.sucesso && a.despedidaEnviada)) return 'falhou_apos_despedida';
  if (encerramentos.some((a) => !a.sucesso && ehNaoConfirmada(a.detalhe))) return 'nao_confirmado';
  return null;
}
