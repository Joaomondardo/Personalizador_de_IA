import { type DefinicaoAcao, type PedidoAcao, type RegistroAcao, TETO_ACOES_COM_EFEITO_POR_EXECUCAO } from '../acao';
import { ehDetalheNaoConfirmado } from './planejar-acao';
import { RECUSAS } from './regras-acao';

type MetadadosAcao = Pick<DefinicaoAcao, 'comEfeito' | 'encerra' | 'limitePorExecucao'>;

/**
 * Travas por execução (mesmo `request_id`), a partir do que já está em `action_logs`. Função pura: devolve o texto da recusa
 * (sem dado pessoal e sem "não confirmada": nada foi enviado ao canal) ou `null` se a ação pode seguir.
 *
 *  1. Qualquer ação depois de um encerramento bem-sucedido é recusada.
 *  2. Uma ação não passa do seu limite por execução (ação com efeito: 1).
 *  3. No máximo um encerrador: um encerrador anterior que teve sucesso, ou que ficou "não confirmada" (pode ter acontecido), barra outro.
 *     Uma recusa clara anterior (nada foi feito) não barra.
 *  4. Teto de ações com efeito por execução; recusas e falhas já gravadas contam, para o modelo não insistir em laço.
 *
 * `metadados` devolve os metadados do nome gravado, ou `null` para um nome que o gateway não conhece (registros antigos): ignorado.
 */
export function avaliarTravasDaExecucao(
  pedido: PedidoAcao,
  meta: MetadadosAcao,
  anteriores: readonly Pick<RegistroAcao, 'acao' | 'conversaId' | 'sucesso' | 'detalhe'>[],
  metadados: (acao: string) => MetadadosAcao | null,
): string | null {
  const daConversa = anteriores
    .filter((r) => r.conversaId === pedido.conversaId)
    .map((r) => ({ registro: r, meta: metadados(r.acao) }))
    .filter((x): x is { registro: (typeof anteriores)[number]; meta: MetadadosAcao } => x.meta !== null);

  if (daConversa.some((x) => x.meta.encerra && x.registro.sucesso)) return RECUSAS.atendimentoEncerrado;

  if (meta.limitePorExecucao !== null && daConversa.filter((x) => x.registro.acao === pedido.acao).length >= meta.limitePorExecucao) {
    return meta.comEfeito ? RECUSAS.acaoJaFeita : RECUSAS.consultaEsgotada;
  }

  if (meta.encerra && daConversa.some((x) => x.meta.encerra && (x.registro.sucesso || ehDetalheNaoConfirmado(x.registro.detalhe)))) {
    return RECUSAS.encerramentoJaFeito;
  }

  if (meta.comEfeito && daConversa.filter((x) => x.meta.comEfeito).length >= TETO_ACOES_COM_EFEITO_POR_EXECUCAO) return RECUSAS.tetoDeAcoes;

  return null;
}
