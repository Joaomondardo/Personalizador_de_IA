import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroConflito } from '../../../../compartilhado/domain/erros';
import { Transacao } from '../../../../compartilhado/domain/transacao';
import { TravaExclusiva } from '../../../../compartilhado/domain/trava-exclusiva';
import { AgentesApi } from '../../../agentes/application/api/agentes.api';
import type { SessaoTeste } from '../../domain/teste';
import { exigirEmpresaFechada } from '../permissoes';
import { TESTE_REPOSITORIO, type TesteRepositorio } from '../ports/teste-repositorio.port';

@Injectable()
export class ReiniciarTesteUseCase {
  constructor(
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(TESTE_REPOSITORIO) private readonly repositorio: TesteRepositorio,
    private readonly transacao: Transacao,
    private readonly travas: TravaExclusiva,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string): Promise<SessaoTeste> {
    exigirEmpresaFechada(ctx0);
    const ctx = ctx0.paraTenant(ctx0.exigirTenant());
    const tenantId = ctx.exigirTenant();
    const usuarioId = ctx.usuarioId ?? 'sistema';
    // Garante que o agente existe e é desta empresa (404 caso contrário).
    await this.agentes.compilarRascunho(ctx, agenteId);
    const chave = `teste:${tenantId}:${agenteId}:${usuarioId}`;
    // Encerrar a sessão não apaga as mensagens (tabela só de inserção): elas só deixam de aparecer no chat.
    const r = await this.travas.tentar(chave, async () => {
      if (ctx.usuarioId) await this.transacao.executar(ctx, (t) => this.repositorio.encerrarSessoes(ctx, agenteId, ctx.usuarioId as string, t));
    });
    if (!r.obtida) throw new ErroConflito('Aguarde o agente terminar de responder antes de reiniciar o teste.', 'TESTE_EM_ANDAMENTO');
    return { conversaId: null };
  }
}
