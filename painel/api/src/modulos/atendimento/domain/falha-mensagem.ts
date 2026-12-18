import { z } from 'zod';
import { payloadProcessarSchema } from './atendimento';

/**
 * Mensagens que falharam por motivo que o contato não causou e que vale tentar de novo (decisão do dono do produto, 13/12/2026).
 * Os outros códigos de falha do motor (`limite_iteracoes`, `teto_tokens`) não são gravados: repetir daria o mesmo resultado.
 */
export const CODIGOS_FALHA_REPROCESSAVEIS = ['erro_provedor', 'tempo_esgotado', 'erro_interno'] as const;
export type CodigoFalhaReprocessavel = (typeof CODIGOS_FALHA_REPROCESSAVEIS)[number];

export function ehCodigoReprocessavel(codigo: string | null | undefined): codigo is CodigoFalhaReprocessavel {
  return CODIGOS_FALHA_REPROCESSAVEIS.includes(codigo as CodigoFalhaReprocessavel);
}

/** O texto cifrado da mensagem fica guardado por no máximo 24 horas (exceção consciente à regra de não guardar conteúdo). */
export const VALIDADE_FALHA_MS = 24 * 60 * 60_000;
/** Limpeza periódica dos textos vencidos (só com o worker ativo); listar também limpa a empresa. */
export const INTERVALO_LIMPEZA_FALHAS_MS = 60 * 60_000;
/** Depois do prazo original, quanto esperar antes de encerrar como EXPIRADA uma falha que ficou em REPROCESSANDO (job FALHOU ou CANCELADO). */
export const FOLGA_REPROCESSO_PRESO_MS = 60 * 60_000;
export const MAX_LOTE_REPROCESSO = 50;
/** Reprocessos em lote saem escalonados, para não despejar a fila (e o provedor) de uma vez. */
export const ESPACO_ENTRE_REPROCESSOS_MS = 2000;
export const LIMITE_LISTA_FALHAS_PADRAO = 50;
export const LIMITE_LISTA_FALHAS_MAXIMO = 100;

export const STATUS_FALHA = ['PENDENTE', 'REPROCESSANDO', 'REPROCESSADA', 'DESCARTADA', 'EXPIRADA'] as const;
export type StatusFalha = (typeof STATUS_FALHA)[number];

export type MotivoBloqueio = 'FALHA_JA_TRATADA' | 'FALHA_EXPIRADA' | 'CONVERSA_SEGUIU' | 'AGENTE_NAO_PUBLICADO' | 'WEBHOOK_TROCADO';

export const MENSAGENS_BLOQUEIO: Record<MotivoBloqueio, string> = {
  FALHA_JA_TRATADA: 'Esta falha já foi reprocessada ou descartada.',
  FALHA_EXPIRADA: 'O texto desta mensagem já foi apagado (passou das 24 horas).',
  CONVERSA_SEGUIU: 'A conversa já seguiu: chegou uma mensagem mais nova do contato. Responder esta agora ficaria fora de ordem.',
  AGENTE_NAO_PUBLICADO: 'O agente não está publicado. Publique-o antes de reprocessar.',
  WEBHOOK_TROCADO: 'O webhook do agente foi trocado ou revogado depois da falha. A mensagem não pertence mais ao endereço atual.',
};

/** O que fica cifrado: nada além disto, e só até a falha ser tratada ou expirar. */
export const payloadFalhaSchema = z.object({
  mensagem: payloadProcessarSchema.shape.mensagem,
  contato: payloadProcessarSchema.shape.contato,
  recebidoEm: z.string(),
});
export type PayloadFalha = z.infer<typeof payloadFalhaSchema>;

export interface AgenteParaDecidir {
  status: string;
  versaoPublicadaId: string | null;
  /** `null`: webhook revogado (ou nunca gerado). */
  webhookGeradoEm: Date | null;
}

export interface FalhaParaDecidir {
  status: StatusFalha;
  criadoEm: Date;
  expiraEm: Date;
}

/**
 * Por que esta falha não pode ser reprocessada agora, ou `null` se pode. Não olha a conversa (isso exige a fila): quem chama
 * confere `CONVERSA_SEGUIU` depois, só se esta função devolver `null`.
 */
export function motivoDeBloqueio(falha: FalhaParaDecidir, agente: AgenteParaDecidir | null, agora: Date): MotivoBloqueio | null {
  if (falha.status === 'EXPIRADA') return 'FALHA_EXPIRADA';
  if (falha.status !== 'PENDENTE') return 'FALHA_JA_TRATADA';
  if (falha.expiraEm.getTime() <= agora.getTime()) return 'FALHA_EXPIRADA';
  if (!agente || agente.status !== 'PUBLICADO' || !agente.versaoPublicadaId) return 'AGENTE_NAO_PUBLICADO';
  // Revogado (sem data) ou gerado de novo depois da falha: o caminho por onde a mensagem entrou não vale mais.
  if (!agente.webhookGeradoEm || agente.webhookGeradoEm.getTime() > falha.criadoEm.getTime()) return 'WEBHOOK_TROCADO';
  return null;
}
