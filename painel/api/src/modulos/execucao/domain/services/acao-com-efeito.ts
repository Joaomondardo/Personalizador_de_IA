import type { AcaoExecutada } from '../execucao';
import { ehNaoConfirmada } from './interpretar-encerramento';

/**
 * Ações do gateway que mudam algo fora do agente (nota, contato, card, transferência, conclusão). Espelha `acoesComEfeito()` do
 * módulo `acoes` (que o `domain` daqui não pode importar); o teste de paridade em `execucao.spec.ts` falha se uma lista ficar para trás.
 */
export const NOMES_ACOES_COM_EFEITO: readonly string[] = [
  'transferir_atendimento',
  'concluir_atendimento',
  'atualizar_contato',
  'criar_card_crm',
  'alterar_card_crm',
  'anotar_card',
  'marcar_resultado_card',
];

/**
 * A execução já mexeu (ou pode ter mexido) no mundo? Verdadeiro se alguma ação com efeito deu certo, ou se terminou "não confirmada"
 * (o gateway não respondeu a tempo: pode ter acontecido) ou falhou depois de a despedida ter saído (repetir mandaria a despedida de novo). Repetir a execução do zero (outro `request_id`) repetiria a ação.
 */
export function houveAcaoComEfeito(acoes: readonly AcaoExecutada[]): boolean {
  return acoes.some((a) => NOMES_ACOES_COM_EFEITO.includes(a.acao) && !a.simulada && (a.sucesso || ehNaoConfirmada(a.detalhe) || a.despedidaEnviada === true));
}
