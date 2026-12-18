import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import type { RequisicaoBruta } from '../../../canais/application/api/canais.api';
import type { ResultadoWebhook } from '../../domain/atendimento';

export type { MotivoIgnorado, ResultadoWebhook } from '../../domain/atendimento';

export interface AtendimentoApi {
  /**
   * Webhook `POST /webhooks/agent/:webhookId`: acha o agente pelo endereço (sem segredo: o endereço é a credencial), normaliza o
   * evento e enfileira `atendimento.processar_mensagem` com idempotência por mensagem. `ctx` é de sistema.
   * Nunca lança por entrada inválida: devolve o motivo.
   */
  receberWebhook(ctx: ContextoAcesso, webhookId: string, req: RequisicaoBruta): Promise<ResultadoWebhook>;
  /**
   * Telefone do contato da conversa que o agente está atendendo AGORA (job `atendimento.processar_mensagem` em execução), ou `null`
   * (sem atendimento em curso ou evento sem telefone). O telefone só existe no payload enquanto o job roda e é apagado ao concluir.
   * Dado pessoal: quem chama não pode registrá-lo em log, auditoria nem texto devolvido ao modelo.
   */
  telefoneDoContatoEmAtendimento(ctx: ContextoAcesso, filtro: { agenteId: string; conversaId: string }): Promise<string | null>;
  /**
   * Id do contato NO CANAL da conversa que o agente está atendendo AGORA (mesmo job e mesmas regras do telefone), ou `null`. Serve para ligar o
   * card do CRM ao contato. Não é o telefone, mas continua sendo identificador de pessoa: quem chama não o registra em log nem em auditoria.
   */
  contatoIdEmAtendimento(ctx: ContextoAcesso, filtro: { agenteId: string; conversaId: string }): Promise<string | null>;
}

export const AtendimentoApi = Symbol('AtendimentoApi');
