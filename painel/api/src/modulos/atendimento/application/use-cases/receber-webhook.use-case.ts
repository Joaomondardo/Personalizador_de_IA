import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContextoAcesso } from '../../../../compartilhado/domain/contexto-acesso';
import { AMBIENTE, type Ambiente } from '../../../../compartilhado/infrastructure/ambiente';
import { AgentesApi } from '../../../agentes/application/api/agentes.api';
import { AuditoriaApi } from '../../../auditoria/application/api/auditoria.api';
import { CanaisApi, type CredenciaisCanal, ErroPayloadInvalido, type MensagemEntrante, type RequisicaoBruta, type TipoCanal } from '../../../canais/application/api/canais.api';
import { EmpresasApi } from '../../../empresas/application/api/empresas.api';
import { FilaApi } from '../../../fila/application/api/fila.api';
import { JanelaDeAvisos } from '../../domain/services/janela-avisos';
import { GuardaConversaEncerrada } from '../services/guarda-conversa-encerrada';
import { TetoWebhookEmpresa } from '../services/teto-webhook-empresa';
import {
  JANELA_AVISO_ENCERRADA_MS,
  JANELA_AVISO_TETO_MS,
  JANELA_RECUSA_WEBHOOK_MS,
  JANELA_SEM_AGENTE_MS,
  JOB_PROCESSAR_MENSAGEM,
  PRIORIDADE_ATENDIMENTO,
  type PayloadProcessar,
  type ResultadoWebhook,
} from '../../domain/atendimento';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ReceberWebhookUseCase {
  private readonly logger = new Logger('Atendimento');
  private readonly avisosRecusa = new JanelaDeAvisos(JANELA_RECUSA_WEBHOOK_MS);
  private readonly avisosSemAgente = new JanelaDeAvisos(JANELA_SEM_AGENTE_MS);
  private readonly avisosTeto = new JanelaDeAvisos(JANELA_AVISO_TETO_MS);
  private readonly avisosEncerrada = new JanelaDeAvisos(JANELA_AVISO_ENCERRADA_MS);

  constructor(
    @Inject(AgentesApi) private readonly agentes: AgentesApi,
    @Inject(EmpresasApi) private readonly empresas: EmpresasApi,
    @Inject(CanaisApi) private readonly canais: CanaisApi,
    @Inject(FilaApi) private readonly fila: FilaApi,
    @Inject(AuditoriaApi) private readonly auditoria: AuditoriaApi,
    @Inject(AMBIENTE) private readonly ambiente: Ambiente,
    @Inject(TetoWebhookEmpresa) private readonly teto: TetoWebhookEmpresa,
    private readonly guarda: GuardaConversaEncerrada,
  ) {}

  /**
   * Webhook por agente. Nunca registra corpo, texto nem contato, nem o webhookId (ele é a credencial: não há segredo
   * nem cabeçalho de autenticação). Webhook inexistente/revogado/inativo dá sempre o mesmo 401. Empresa sem acesso,
   * agente arquivado ou não publicado: 202 sem enfileirar.
   */
  async executar(ctxSistema: ContextoAcesso, webhookId: string, req: RequisicaoBruta): Promise<ResultadoWebhook> {
    if (!UUID.test(webhookId)) return { aceito: false, motivo: 'WEBHOOK_INVALIDO' };
    const agente = await this.agentes.obterAgentePorWebhook(ctxSistema, webhookId.toLowerCase());
    if (!agente) return { aceito: false, motivo: 'WEBHOOK_INVALIDO' };
    // SEC-07: o canal `simulado` (sem assinatura de terceiro) só vale na demonstração, mesmo que o agente o tenha gravado.
    if (agente.canalTipo === 'simulado' && !this.ambiente.MODO_DEMONSTRACAO) return { aceito: false, motivo: 'WEBHOOK_INVALIDO' };
    const ctx = ctxSistema.paraTenant(agente.tenantId);

    const canalTipo = agente.canalTipo as TipoCanal;
    const canal = this.canais.obter(canalTipo);
    // O token Uppchannel nem é lido na entrada: validar só olha o formato do evento e a janela de tempo.
    const credenciais: CredenciaisCanal = { tenantId: agente.tenantId, uppchannelToken: null, uppchannelApiUrl: this.ambiente.UPPCHANNEL_API_URL };
    const validacao = canal.entrada.validar(req, credenciais);
    if (!validacao.valido) {
      const motivo = validacao.motivo ?? 'PAYLOAD_INVALIDO';
      // Amostragem: a recusa pode ser repetida sem custo; a auditoria registra uma linha por janela.
      if (this.avisosRecusa.permitir(`${agente.agenteId}:${motivo}`)) await this.auditar(ctx, `webhook.${motivo.toLowerCase()}`, 'Webhook recusado: janela ou formato inválidos.', { canalTipo, motivo, agenteId: agente.agenteId });
      return { aceito: false, motivo };
    }

    // Evento válido: agora o estado da empresa e do agente pode ser tratado (202 sem enfileirar).
    const empresa = await this.empresas.obterTenant(ctx, agente.tenantId);
    const temAcesso = !!empresa && empresa.ativo && empresa.acessoHabilitado;
    if (!temAcesso || agente.status !== 'PUBLICADO' || !agente.versaoPublicadaId) {
      const motivo = !temAcesso ? 'EMPRESA_SEM_ACESSO' : agente.status === 'ARQUIVADO' ? 'AGENTE_AUSENTE' : 'AGENTE_NAO_PUBLICADO';
      if (this.avisosSemAgente.permitir(`${agente.agenteId}:${motivo}`)) {
        await this.auditar(ctx, 'atendimento.sem_agente', 'Mensagem recebida sem agente publicado para o webhook. Nenhuma resposta foi enviada.', { canalTipo, agenteId: agente.agenteId, motivo });
      }
      return { aceito: true, motivo: motivo === 'AGENTE_AUSENTE' ? 'AGENTE_AUSENTE' : 'AGENTE_NAO_PUBLICADO' };
    }

    let evento: MensagemEntrante;
    try {
      evento = canal.entrada.normalizar(req.corpo);
    } catch (erro) {
      if (erro instanceof ErroPayloadInvalido) return { aceito: false, motivo: 'PAYLOAD_INVALIDO' };
      throw erro;
    }

    // Conversa que o agente já transferiu ou concluiu (há menos de 24 h): 202 e descarte, ANTES do teto e do job (nada de tokens, nada de
    // consumo do teto por empresa por uma conversa que já acabou). Auditoria amostrada, sem dado pessoal.
    if (await this.guarda.estaEncerrada(ctx, { agenteId: agente.agenteId, canalTipo, conversaId: evento.conversaId })) {
      if (this.avisosEncerrada.permitir(agente.agenteId)) {
        await this.auditar(ctx, 'atendimento.ignorado_pos_encerramento', 'Mensagem de conversa já encerrada pelo agente: aceita e descartada.', { canalTipo, agenteId: agente.agenteId, origem: 'webhook' });
      }
      return { aceito: true, motivo: 'CONVERSA_ENCERRADA' };
    }

    // Teto por empresa (todos os agentes, qualquer IP): só aqui, quando a mensagem seria mesmo enfileirada e gastaria tokens.
    // Webhook desconhecido, formato inválido e 202 sem agente não passam por aqui e não consomem o teto (um atacante sem payload
    // válido não derruba a empresa). Quem tem o caminho e envia payload válido consome, e é isso que o teto limita.
    // Reentrega duplicada também conta (a idempotência só é conhecida ao enfileirar): é conservador e raro.
    const teto = await this.teto.consumir(ctx, agente.tenantId);
    if (!teto.permitido) {
      if (this.avisosTeto.permitir(agente.tenantId)) {
        await this.auditar(ctx, 'webhook.teto_empresa', 'Teto de mensagens por minuto da empresa atingido. Mensagens recusadas até a janela virar.', {
          canalTipo,
          agenteId: agente.agenteId,
          limite: teto.limite,
          aguardarSegundos: teto.aguardarSegundos,
        });
      }
      return { aceito: false, motivo: 'TETO_EMPRESA', aguardarSegundos: teto.aguardarSegundos };
    }

    const agora = new Date();
    const payload: PayloadProcessar = {
      canalTipo,
      agenteId: agente.agenteId,
      conversaId: evento.conversaId,
      contato: { id: evento.contato.id, nome: evento.contato.nome, ...(evento.contato.telefone ? { telefone: evento.contato.telefone } : {}) },
      mensagem: { id: evento.mensagem.id, texto: evento.mensagem.texto, tipo: evento.mensagem.tipo },
      recebidoEm: evento.recebidoEm.toISOString(),
      chegouEm: agora.toISOString(),
    };
    // Mensagens seguidas: o job só roda depois da espera. Se nesse meio-tempo chegar outra mensagem da conversa, o processamento repassa
    // o texto para ela (a mais nova responde tudo junto). Toda mensagem espera, para as respostas saírem na ordem em que chegaram.
    const esperaMs = this.ambiente.ATENDIMENTO_ESPERA_AGRUPAR_MS ?? 0;
    // Idempotência por (empresa, agente, canal, mensagem): reentrega do webhook não duplica o atendimento.
    const job = await this.fila.enfileirar(ctx, {
      tipo: JOB_PROCESSAR_MENSAGEM,
      payload: payload as unknown as Record<string, unknown>,
      prioridade: PRIORIDADE_ATENDIMENTO,
      chaveIdempotencia: `atendimento:${agente.agenteId}:${canalTipo}:${evento.mensagem.id}`,
      // Texto da mensagem, nome e telefone do contato e os textos agrupados: apagados do payload quando o job termina.
      camposSensiveis: ['mensagem', 'contato', 'anteriores'],
      agenteId: agente.agenteId,
      ...(esperaMs > 0 ? { executarApos: new Date(agora.getTime() + esperaMs) } : {}),
    });
    return job.duplicado ? { aceito: true, motivo: 'DUPLICADA', jobId: job.id } : { aceito: true, jobId: job.id };
  }

  private async auditar(ctx: ContextoAcesso, tipo: string, resumo: string, mudancas: Record<string, unknown>): Promise<void> {
    try {
      await this.auditoria.registrar(ctx, { tipo, entidade: 'webhook', resumo, mudancas });
    } catch (erro) {
      this.logger.error('Não foi possível gravar a auditoria do webhook.', erro instanceof Error ? erro.message : String(erro));
    }
  }
}
