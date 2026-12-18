import type { ParametrosAcao, PedidoAcao } from '../acao';
import { type DecisaoPlano, obterRegra, RECUSAS, type RegraAcao, type SnapshotDaAcao } from './regras-acao';

export { RECUSAS } from './regras-acao';
export type { DecisaoPlano, PlanoAcao, SnapshotDaAcao } from './regras-acao';

/**
 * Regras do gateway que só dependem do pedido e do snapshot (spec 6.5). Função pura. Confere o dono do
 * snapshot, valida os parâmetros contra o esquema estrito da ação e delega a regra da habilidade à Strategy da ação
 * (`regras-acao.ts`), que recebe o snapshot com a configuração congelada e os parâmetros já validados.
 */
export function planejarAcao(pedido: PedidoAcao, snapshot: SnapshotDaAcao, regra: RegraAcao = obterRegra(pedido.acao)): DecisaoPlano {
  if (snapshot.tenantId !== pedido.tenantId || snapshot.agenteId !== pedido.agenteId || snapshot.modo !== pedido.modo) {
    return { ok: false, detalhe: RECUSAS.snapshotInvalido };
  }
  const parametros = regra.parametros.safeParse(pedido.parametros ?? {});
  // Formato fora do esquema (tipo errado, chave desconhecida): nada foi chamado, então o modelo pode corrigir e tentar de novo.
  if (!parametros.success) return { ok: false, detalhe: RECUSAS.parametrosInvalidos, repetivel: true };
  return regra.planejar({ ...pedido, parametros: limparParametros(parametros.data) }, snapshot);
}

/** Só strings seguem adiante (o contrato só admite texto do modelo); `undefined` de campo opcional some. */
function limparParametros(dados: unknown): ParametrosAcao {
  const saida: Record<string, string> = {};
  if (dados !== null && typeof dados === 'object') {
    for (const [chave, valor] of Object.entries(dados as Record<string, unknown>)) if (typeof valor === 'string') saida[chave] = valor;
  }
  return saida;
}

const NAO_CONFIRMADA = /n[aã]o\s+(foi\s+)?confirmad/i;

/** O detalhe sinaliza ação possivelmente efetivada ("não confirmada")? Mesmo critério de `marcarNaoConfirmada`. */
export function ehDetalheNaoConfirmado(detalhe: string): boolean {
  return NAO_CONFIRMADA.test(detalhe);
}

/** Resultado incerto precisa dizer "não confirmada": o motor e a `ExecucaoApi` reconhecem o prefixo. */
export function marcarNaoConfirmada(detalhe: string): string {
  return ehDetalheNaoConfirmado(detalhe) ? detalhe : `Ação não confirmada: ${detalhe}`;
}
