import { z } from 'zod';
import { TIPOS_CANAL } from './canal';

/** Tipo do job de envio (docs/architecture.md, seção 8). */
export const JOB_ENVIAR_MENSAGEM = 'canais.enviar_mensagem';

/** Prioridade 0: resposta ao contato passa à frente de ingestão (seção 8). */
export const PRIORIDADE_ENVIO = 0;

export const PREFIXO_CHAVE_ENVIO = 'envio:';

/** Limites de uma sequência (docs/arquitetura/formatacao-da-mensagem.md, seção 4). */
export const MAX_PARTES_SEQUENCIA = 6;

/**
 * Metadados NÃO sensíveis da sequência (só ids, contagens e instantes): sobrevivem à limpeza do payload e bastam para auditar a
 * interrupção, inclusive quando a fila desiste do job por lease expirado. O texto das partes seguintes fica em `restantes` (sensível).
 */
export const sequenciaEnvioSchema = z.object({
  chave: z.string().min(1).max(300),
  indice: z.number().int().min(0).max(MAX_PARTES_SEQUENCIA - 1),
  total: z.number().int().min(2).max(MAX_PARTES_SEQUENCIA),
  atrasoSegundos: z.number().int().min(0).max(3600),
  agenteId: z.string().uuid().optional(),
  /** Quando a sequência começou: atividade da conversa criada depois disso é mais nova que esta resposta. */
  inicio: z.string().datetime(),
});
export type SequenciaEnvio = z.infer<typeof sequenciaEnvioSchema>;

/**
 * Chave do job da parte `indice`. A 1ª usa a chave de sempre (`resp:<idExterno>`); as demais usam o prefixo `seq:<n>:`, que nenhuma chave
 * de resposta começa (todas começam por `resp:`), então um id externo terminado em `:<n>` nunca colide.
 */
export function chaveDaParte(chave: string, indice: number): string {
  return indice === 0 ? chave : `seq:${indice}:${chave}`;
}

/** O texto vai no payload do job (é o que será enviado); nunca vai para `jobs.erro`, log ou auditoria. */
export const payloadEnvioSchema = z.object({
  canalTipo: z.enum(TIPOS_CANAL as [string, ...string[]]),
  conversaId: z.string().min(1).max(200),
  texto: z.string().min(1).max(10_000),
  /** Texto das partes seguintes (sensível: apagado quando o job termina ou falha). */
  restantes: z.array(z.string().min(1).max(10_000)).max(MAX_PARTES_SEQUENCIA - 1).optional(),
  sequencia: sequenciaEnvioSchema.optional(),
});

export type PayloadEnvio = z.infer<typeof payloadEnvioSchema>;
