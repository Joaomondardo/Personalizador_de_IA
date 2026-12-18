import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { type PedidoAcao, type RegistroAcao, type ResultadoAcao } from '../../domain/acao';
import { type ConsultaSnapshotTeste, RegistroConsultaSnapshotTeste } from '../ports/consulta-snapshot-teste.port';
import { ACAO_LOG_REPOSITORIO, type AcaoLogRepositorio } from '../ports/acao-log-repositorio.port';
import { EstrategiaAcaoFactory } from '../estrategias/estrategia-acao';
import { ExecutarAcaoUseCase } from '../use-cases/executar-acao.use-case';
import type { AcoesApi } from './acoes.api';

@Injectable()
export class AcoesApiService implements AcoesApi {
  constructor(
    private readonly executarAcao: ExecutarAcaoUseCase,
    private readonly registro: RegistroConsultaSnapshotTeste,
    private readonly estrategias: EstrategiaAcaoFactory,
    @Inject(ACAO_LOG_REPOSITORIO) private readonly repositorio: AcaoLogRepositorio,
  ) {}

  private readonly logger = new Logger('Acoes');

  executar(ctx: ContextoAcesso, pedido: PedidoAcao): Promise<ResultadoAcao> {
    return this.executarAcao.executar(ctx, pedido);
  }

  registrarConsultaSnapshotTeste(consulta: ConsultaSnapshotTeste): void {
    this.registro.registrar(consulta);
  }

  async acoesDaExecucao(ctx: ContextoAcesso, tenantId: string, requestId: string): Promise<RegistroAcao[]> {
    // Um contexto de cliente só lê a própria empresa; Upp e sistema entram no tenant pedido.
    const ctxT = ctx.ehGlobal ? ctx.paraTenant(tenantId) : ctx.tenantId === tenantId ? ctx : null;
    if (!ctxT || !requestId.trim()) return [];
    try {
      const comEfeito = this.estrategias.acoesComEfeito();
      const todos = await this.repositorio.listarPorRequestId(ctxT, tenantId, requestId);
      return todos.filter((r) => comEfeito.includes(r.acao));
    } catch (erro) {
      this.logger.error('Falha ao ler as ações da execução.', erro instanceof Error ? erro.message : String(erro));
      return [];
    }
  }
}
