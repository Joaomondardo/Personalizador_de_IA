import { Inject, Injectable } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { ErroProibido } from '../../../../compartilhado/domain/erros';
import { ehPapelGestor, ehPapelUpp } from '../../../../compartilhado/domain/papeis';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { escopoDaEmpresa } from '../permissoes';
import { ServicoAgente } from '../services/servico-agente';
import { caminhoDoWebhook } from './webhooks-agente.use-case';

export interface WebhookVisivel {
  configurado: boolean;
  caminho: string | null;
  geradoEm: Date | null;
  canalTipo: string;
}

/** Uma auditoria por pessoa+agente a cada 10 min: a tela consulta a cada abertura e não pode inundar a trilha. */
export const JANELA_AUDITORIA_CONSULTA_MS = 10 * 60_000;
const LIMITE_CHAVES_AMOSTRA = 5_000;

/**
 * `GET /agents/:id/webhook`: o gestor da empresa VÊ o endereço do webhook do agente (gerar e trocar também valem para ele; revogar segue só com a Upp).
 * O caminho é a credencial: sai só nesta resposta (`no-store`), nunca na listagem, no detalhe, em log nem na auditoria.
 */
@Injectable()
export class ConsultarWebhookAgenteUseCase {
  /** Última auditoria por empresa+pessoa+agente. Por instância: no pior caso, uma linha a mais por instância na janela. */
  private readonly ultimaAuditoria = new Map<string, number>();

  constructor(
    private readonly servico: ServicoAgente,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
  ) {}

  async executar(ctx0: ContextoAcesso, agenteId: string): Promise<WebhookVisivel> {
    if (!ehPapelGestor(ctx0.papel) && !ehPapelUpp(ctx0.papel)) throw new ErroProibido('Só o gestor da empresa vê o endereço do webhook.');
    const ctx = escopoDaEmpresa(ctx0);
    // 404 se o agente não é DESTA empresa (RLS + filtro por tenant).
    const agente = await this.servico.exigirAgente(ctx, agenteId, {});
    const configurado = agente.webhookId !== null;
    if (configurado) await this.auditarAmostrado(ctx, agente.id, agente.nome);
    return {
      configurado,
      caminho: agente.webhookId ? caminhoDoWebhook(agente.webhookId) : null,
      geradoEm: agente.webhookGeradoEm,
      canalTipo: agente.canalTipo,
    };
  }

  private async auditarAmostrado(ctx: ContextoAcesso, agenteId: string, nome: string): Promise<void> {
    const agora = Date.now();
    const chave = `${ctx.exigirTenant()}:${ctx.usuarioId ?? ctx.usuarioNome}:${agenteId}`;
    const anterior = this.ultimaAuditoria.get(chave);
    if (anterior !== undefined && agora - anterior < JANELA_AUDITORIA_CONSULTA_MS) return;
    if (this.ultimaAuditoria.size >= LIMITE_CHAVES_AMOSTRA) {
      for (const [k, quando] of this.ultimaAuditoria) if (agora - quando >= JANELA_AUDITORIA_CONSULTA_MS) this.ultimaAuditoria.delete(k);
      if (this.ultimaAuditoria.size >= LIMITE_CHAVES_AMOSTRA) this.ultimaAuditoria.clear();
    }
    this.ultimaAuditoria.set(chave, agora);
    await this.auditoria.registrar(ctx, {
      tipo: 'agente.webhook_consultado',
      entidade: 'agent',
      entidadeId: agenteId,
      resumo: `Endereço do webhook do agente ${nome} consultado.`,
      mudancas: { agenteId },
    });
  }
}
