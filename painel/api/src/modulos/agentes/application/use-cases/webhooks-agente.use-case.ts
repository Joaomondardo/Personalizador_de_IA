import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../../../compartilhado/domain/erros';
import { ehPapelGestor } from '../../../../compartilhado/domain/papeis';
import { Transacao, type TransacaoCtx } from '../../../../compartilhado/domain/transacao';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { FilaApi } from '../../../fila/application/api/fila.api';
import type { TipoCanalAgente } from '../../domain/registros';
import { agruparCancelados } from '../../domain/webhook-fila';
import { ServicoAgente } from '../services/servico-agente';

export interface ItemWebhook {
  agenteId: string;
  nome: string;
  status: string;
  canalTipo: string;
  webhookConfigurado: boolean;
  caminho: string | null;
  geradoEm: Date | null;
}

export interface WebhookGerado {
  caminho: string;
  /** Quantos jobs pendentes do agente foram cancelados junto (0 quando `cancelarFila` não foi pedido). */
  filaCancelada: number;
}

export interface ResumoFilaWebhook {
  pendentes: number;
  emExecucao: number;
  maisAntigaEm: Date | null;
}

export const caminhoDoWebhook = (webhookId: string): string => `/webhooks/agent/${webhookId}`;

/** Webhook por agente: a Upp gera, rotaciona e revoga; o gestor da empresa gera e troca o do próprio agente (revogar segue só com a Upp). Não há segredo: o caminho (webhookId aleatório) é a credencial e nunca vai a log nem a auditoria. */
@Injectable()
export class WebhooksAgenteUseCase {
  constructor(
    private readonly servico: ServicoAgente,
    private readonly transacao: Transacao,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(FilaApi) private readonly fila: FilaApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
  ) {}

  async listar(ctx: ContextoAcesso, tenantId: string): Promise<ItemWebhook[]> {
    const ctxT = await this.escopo(ctx, tenantId);
    const agentes = await this.servico.repositorio.listarComWebhook(ctxT);
    return agentes.map((a) => ({
      agenteId: a.id,
      nome: a.nome,
      status: a.status,
      canalTipo: a.canalTipo,
      webhookConfigurado: a.webhookId !== null,
      caminho: a.webhookId ? caminhoDoWebhook(a.webhookId) : null,
      geradoEm: a.webhookGeradoEm,
    }));
  }

  async gerar(
    ctx: ContextoAcesso,
    tenantId: string,
    agenteId: string,
    entrada: { canalTipo?: TipoCanalAgente; cancelarFila?: boolean },
  ): Promise<WebhookGerado> {
    const ctxT = await this.escopo(ctx, tenantId);
    return this.gerarNoEscopo(ctxT, tenantId, agenteId, entrada);
  }

  /** O gestor gera/troca o webhook do PRÓPRIO agente: a empresa vem sempre da sessão, nunca do pedido. Mesmas regras da rota da Upp. */
  async gerarDaEmpresa(ctx: ContextoAcesso, agenteId: string, entrada: { canalTipo?: TipoCanalAgente; cancelarFila?: boolean }): Promise<WebhookGerado> {
    const ctxT = this.escopoGestor(ctx);
    return this.gerarNoEscopo(ctxT, ctxT.exigirTenant(), agenteId, entrada);
  }

  /** Fila pendente do agente, para o gestor decidir se cancela antes de trocar o endereço. */
  async resumoDaFilaDaEmpresa(ctx: ContextoAcesso, agenteId: string): Promise<ResumoFilaWebhook> {
    const ctxT = this.escopoGestor(ctx);
    await this.servico.exigirAgente(ctxT, agenteId, {});
    return this.fila.resumirFilaDoAgente(ctxT, { agenteId });
  }

  private async gerarNoEscopo(
    ctxT: ContextoAcesso,
    tenantId: string,
    agenteId: string,
    entrada: { canalTipo?: TipoCanalAgente; cancelarFila?: boolean },
  ): Promise<WebhookGerado> {
    // SEC-07: o canal `simulado` (envio fingido, sem assinatura real) só existe na demonstração.
    if (entrada.canalTipo === 'simulado' && !this.ambiente.MODO_DEMONSTRACAO) {
      throw new ErroValidacao('Confira os campos destacados.', [{ campo: 'canalTipo', mensagem: 'O canal simulado só existe no modo de demonstração.' }]);
    }
    return this.transacao.executar(ctxT, async (t) => {
      // 404 se o agente não é DESTA empresa (nunca vaza agente de outra).
      const agente = await this.servico.exigirAgente(ctxT, agenteId, { bloquear: true }, t);
      this.servico.exigirNaoArquivado(agente);
      const configurado = agente.webhookId !== null;
      // Gerar de novo troca o caminho: o anterior deixa de valer na hora (o caminho é a única credencial).
      const webhookId = randomUUID();
      await this.servico.repositorio.gravarWebhook(
        ctxT,
        agente.id,
        {
          webhookId,
          webhookGeradoEm: new Date(),
          ...(entrada.canalTipo ? { canalTipo: entrada.canalTipo } : {}),
        },
        t,
      );
      // Na MESMA transação da troca: se algo falhar, o caminho antigo volta a valer e a fila fica como estava.
      const cancelamento = await this.cancelarFila(ctxT, agente.id, entrada.cancelarFila === true, t);
      await this.auditoria.registrar(
        ctxT,
        {
          tipo: configurado ? 'agente.webhook_rotacionado' : 'agente.webhook_gerado',
          tenantId,
          entidade: 'agent',
          entidadeId: agente.id,
          resumo: `Webhook do agente ${agente.nome} ${configurado ? 'rotacionado' : 'gerado'}.`,
          // Só o que mudou, nunca o caminho.
          mudancas: { endereco: true, ...(entrada.canalTipo ? { canalTipo: entrada.canalTipo } : {}), ...cancelamento.mudancas },
        },
        t,
      );
      return { caminho: caminhoDoWebhook(webhookId), filaCancelada: cancelamento.total };
    });
  }

  async revogar(ctx: ContextoAcesso, tenantId: string, agenteId: string, opcoes: { cancelarFila?: boolean } = {}): Promise<void> {
    const ctxT = await this.escopo(ctx, tenantId);
    await this.transacao.executar(ctxT, async (t) => {
      const agente = await this.servico.exigirAgente(ctxT, agenteId, { bloquear: true }, t);
      await this.servico.repositorio.limparWebhook(ctxT, agente.id, t);
      const cancelamento = await this.cancelarFila(ctxT, agente.id, opcoes.cancelarFila === true, t);
      await this.auditoria.registrar(
        ctxT,
        {
          tipo: 'agente.webhook_revogado',
          tenantId,
          entidade: 'agent',
          entidadeId: agente.id,
          resumo: `Webhook do agente ${agente.nome} revogado.`,
          mudancas: cancelamento.mudancas,
        },
        t,
      );
    });
  }

  /** O que ainda espera na fila do agente (ele só enxerga o próprio agente, da empresa da rota). */
  async resumoDaFila(ctx: ContextoAcesso, tenantId: string, agenteId: string): Promise<ResumoFilaWebhook> {
    const ctxT = await this.escopo(ctx, tenantId);
    await this.servico.exigirAgente(ctxT, agenteId, {});
    return this.fila.resumirFilaDoAgente(ctxT, { agenteId });
  }

  /** Só contagens: a auditoria nunca recebe texto, contato nem identificador de mensagem. */
  private async cancelarFila(ctxT: ContextoAcesso, agenteId: string, pedido: boolean, t: TransacaoCtx): Promise<{ total: number; mudancas: Record<string, unknown> }> {
    if (!pedido) return { total: 0, mudancas: { cancelouFila: false } };
    const r = await this.fila.cancelarPendentes(ctxT, { agenteId }, t);
    return { total: r.total, mudancas: { cancelouFila: true, cancelados: agruparCancelados(r.porTipo), emExecucao: r.emExecucao } };
  }

  private escopoGestor(ctx: ContextoAcesso): ContextoAcesso {
    if (!ehPapelGestor(ctx.papel)) throw new ErroProibido('Só o gestor da empresa gera o endereço de ligação do agente.');
    return ctx.paraTenant(ctx.exigirTenant());
  }

  private async escopo(ctx: ContextoAcesso, tenantId: string): Promise<ContextoAcesso> {
    if (!ctx.ehUpp) throw new ErroProibido('Só a Upp gerencia webhooks de agente.');
    const empresa = await this.empresas.obterTenant(ctx, tenantId);
    if (!empresa) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return ctx.paraTenant(tenantId);
  }
}
