import { z } from 'zod';
import { CANAL_UPPCHANNEL } from '../../../compartilhado/domain/canal-uppchannel';
import { TAMANHO_MAXIMO_NOME_ASSINATURA, tamanhoEmCodePoints } from '../../../compartilhado/domain/assinatura';

export type MotivoIgnorado =
  | 'WEBHOOK_INVALIDO'
  | 'EMPRESA_SEM_ACESSO'
  | 'FORA_DA_JANELA'
  | 'PAYLOAD_INVALIDO'
  | 'AGENTE_AUSENTE'
  | 'AGENTE_NAO_PUBLICADO'
  | 'DUPLICADA'
  | 'TETO_EMPRESA'
  /** A conversa foi encerrada pelo agente (transferida ou concluída) há menos de 24 h: aceita (202) e descartada, sem gastar nada. */
  | 'CONVERSA_ENCERRADA';

/** O webhook responde sempre de forma neutra ao exterior; o motivo vai para a auditoria. */
export interface ResultadoWebhook {
  aceito: boolean;
  motivo?: MotivoIgnorado;
  jobId?: string;
  /** Só com `TETO_EMPRESA`: segundos até a empresa poder enviar de novo (cabeçalho Retry-After). */
  aguardarSegundos?: number;
}

/**
 * Sufixo das chaves de idempotência da cadeia (webhook, `exec:`, `ent:`, `resp:`) num reprocesso: sem ele os marcadores da primeira
 * tentativa bloqueariam o novo envio. A primeira tentativa não tem sufixo, então as chaves de hoje não mudam.
 */
export const sufixoReprocesso = (tentativa?: number): string => (tentativa ? `:r${tentativa}` : '');

export const JOB_PROCESSAR_MENSAGEM = 'atendimento.processar_mensagem';
export const JOB_RESPONDER_MENSAGEM = 'atendimento.responder_mensagem';
export const JOB_MARCADOR_EXECUCAO = 'atendimento.marcador_execucao';

/** Prioridade 0: resposta ao contato passa à frente da ingestão (arquitetura, seção 8). */
export const PRIORIDADE_ATENDIMENTO = 0;

/** Janela em que a ausência de agente de uma mesma conversa é auditada uma única vez. */
export const JANELA_SEM_AGENTE_MS = 10 * 60 * 1000;
/** Recusas de webhook: no máximo uma linha de auditoria por empresa e motivo a cada janela (SEC-03: a auditoria é imutável). */
export const JANELA_RECUSA_WEBHOOK_MS = 10 * 60_000;
/**
 * Guarda de conversa encerrada pelo agente (decisão de 13/12/2026): depois de transferir ou concluir de verdade, as novas mensagens da mesma
 * conversa são aceitas e descartadas por este prazo, contado do encerramento. Passado o prazo a conversa volta a ser atendida (o canal pode
 * reabrir a sessão). A linha vencida é apagada pela limpeza periódica.
 */
export const PRAZO_CONVERSA_ENCERRADA_MS = 24 * 60 * 60 * 1000;
export type MotivoConversaEncerrada = 'transferido' | 'concluido';
/** Mensagens ignoradas por conversa encerrada: no máximo uma linha de auditoria por agente a cada janela (a auditoria é imutável). */
export const JANELA_AVISO_ENCERRADA_MS = 10 * 60_000;

/** Teto por empresa estourado: no máximo uma linha de auditoria por empresa por minuto. */
export const JANELA_AVISO_TETO_MS = 60_000;

/**
 * Mensagens seguidas (agrupamento): o atendimento espera `ATENDIMENTO_ESPERA_AGRUPAR_MS` (padrão 12 s) depois da última mensagem do
 * contato e responde tudo junto, sem passar de `ATENDIMENTO_TETO_AGRUPAR_MS` (padrão 45 s) contados da primeira. Esses dois valores
 * ficam no ambiente (`compartilhado/infrastructure/ambiente.ts`); aqui ficam os limites de tamanho do grupo.
 */
export const MAXIMO_MENSAGENS_AGRUPADAS = 20;
/** Soma dos textos já agrupados acima da qual o job não repassa mais (responde o que tem). O motor aceita até 100 mil caracteres. */
export const MAXIMO_CARACTERES_AGRUPADOS = 40_000;
export const mensagemAnteriorSchema = z.object({ id: z.string().min(1).max(200), texto: z.string(), recebidoEm: z.string() });
export type MensagemAnterior = z.infer<typeof mensagemAnteriorSchema>;

export const payloadProcessarSchema = z.object({
  canalTipo: z.enum([CANAL_UPPCHANNEL, 'simulado']),
  agenteId: z.string().uuid(),
  conversaId: z.string().min(1).max(200),
  contato: z.object({ id: z.string(), nome: z.string(), telefone: z.string().optional() }),
  mensagem: z.object({ id: z.string().min(1).max(200), texto: z.string(), tipo: z.enum(['texto', 'audio', 'outro']) }),
  recebidoEm: z.string(),
  /** Só nos jobs de reprocesso: o número do reprocesso (1, 2...). Muda as chaves de idempotência da cadeia (`:r<n>`). */
  tentativaReprocesso: z.number().int().min(1).max(1000).optional(),
  /** Instante (relógio do painel) em que o webhook recebeu a mensagem. Base do teto do agrupamento; jobs antigos não têm. */
  chegouEm: z.string().optional(),
  /**
   * Mensagens seguidas do mesmo contato que este job passou a responder junto (agrupamento), as mais antigas primeiro. Sensível
   * (`camposSensiveis`): apagado quando o job termina.
   */
  anteriores: z.array(mensagemAnteriorSchema).max(MAXIMO_MENSAGENS_AGRUPADAS).optional(),
  /** Chegada da primeira mensagem do grupo (relógio do painel): o teto conta daqui. Só existe junto de `anteriores`. */
  inicioAgrupamento: z.string().optional(),
  /** Id da mensagem mais nova que passou a responder por esta. Gravado na mesma transação do repasse: um retry não responde de novo. */
  agrupadaEm: z.string().optional(),
});
export type PayloadProcessar = z.infer<typeof payloadProcessarSchema>;

export const CATEGORIAS = ['respondido', 'encerrado', 'falha', 'acao_nao_confirmada', 'execucao_interrompida', 'fora_horario', 'nao_textual'] as const;
export type CategoriaAtendimento = (typeof CATEGORIAS)[number];

export const payloadResponderSchema = z.object({
  canalTipo: z.enum([CANAL_UPPCHANNEL, 'simulado']),
  conversaId: z.string().min(1),
  idExterno: z.string().min(1),
  agenteId: z.string().uuid(),
  versaoId: z.string().uuid(),
  texto: z.string().nullable(),
  /** Mensagens já formatadas (1 a 6, cada uma 1 a 4000), só para `respondido` e `encerrado`. Ausente ou 1 só: envio simples de `texto`. */
  partes: z.array(z.string().min(1).max(4000)).min(1).max(6).optional(),
  /** Nome do agente já limpo que assina a mensagem (`*Nome:*`), ou nulo. Aplicado no envio, nunca no texto do modelo. */
  // Nome do agente já limpo. O corte da assinatura é em code points: o zod conta unidades UTF-16 (emoji = 2), por isso o refine.
  assinatura: z.string().refine((v) => tamanhoEmCodePoints(v) <= TAMANHO_MAXIMO_NOME_ASSINATURA).nullable().optional(),
  atrasoSegundos: z.number().int().min(0).max(3600),
  categoria: z.enum(CATEGORIAS),
  /** Repassa o número do reprocesso para a chave do envio (`resp:<msg>:r<n>`). */
  tentativaReprocesso: z.number().int().min(1).max(1000).optional(),
});
export type PayloadResponder = z.infer<typeof payloadResponderSchema>;
