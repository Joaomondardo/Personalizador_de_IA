import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { PedidoAcao, RegistroAcao, ResultadoAcao } from '../../domain/acao';
import type { ConsultaSnapshotTeste } from '../ports/consulta-snapshot-teste.port';

export type { AcaoGateway, PedidoAcao, RegistroAcao, ResultadoAcao } from '../../domain/acao';
export type { ConsultaSnapshotTeste } from '../ports/consulta-snapshot-teste.port';

export interface AcoesApi {
  /**
   * Valida tenant, habilidade no snapshot e conversa;
   * em modo teste devolve simulado sem chamar canal; em produção usa o canal do agente (simulado em
   * MODO_DEMONSTRACAO); registra em `action_logs`. Nunca lança por falha de validação: devolve `sucesso = false`.
   * Idempotente por `(tenantId, snapshotId, conversaId, acao, requestId)` nas ações com efeito.
   * Um `detalhe` com "não confirmada" significa ação possivelmente efetivada: não repetir às cegas.
   */
  executar(ctx: ContextoAcesso, pedido: PedidoAcao): Promise<ResultadoAcao>;
  /**
   * O módulo `teste` (Lote 3) registra, no `onModuleInit`, como achar o snapshot de teste. Sem registro, ação em
   * modo teste é recusada (`sucesso = false`, `simulada = true`).
   */
  registrarConsultaSnapshotTeste(consulta: ConsultaSnapshotTeste): void;
  /**
   * Ações com efeito (hoje nenhuma; as ferramentas de transferir e concluir voltarão) já registradas em `action_logs` para uma execução (`requestId` enviado
   * ao motor). Usada pela `ExecucaoApi` quando o motor falha depois de o gateway ter agido. Nunca lança: erro vira `[]`.
   */
  acoesDaExecucao(ctx: ContextoAcesso, tenantId: string, requestId: string): Promise<RegistroAcao[]>;
}

export const AcoesApi = Symbol('AcoesApi');
