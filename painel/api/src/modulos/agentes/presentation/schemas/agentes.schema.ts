import { z } from 'zod';

const uuid = z.string().uuid();

export const criarAgenteSchema = z.object({ perfilId: uuid, nome: z.string().trim().min(1).max(200) }).strict();
export type CriarAgenteEntrada = z.infer<typeof criarAgenteSchema>;

export const duplicarAgenteSchema = z.object({ nome: z.string().trim().min(1).max(200).optional() }).strict();
export type DuplicarAgenteEntrada = z.infer<typeof duplicarAgenteSchema>;

export const consultaAgentesSchema = z
  .object({
    busca: z.string().trim().max(120).optional(),
    estado: z.enum(['ATIVOS', 'RASCUNHO', 'PUBLICADO', 'ARQUIVADO', 'TODOS']).optional(),
    pagina: z.coerce.number().int().min(1).default(1),
    porPagina: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export type ConsultaAgentesEntrada = z.infer<typeof consultaAgentesSchema>;

export const alterarRascunhoSchema = z
  .object({
    patch: z.record(z.string(), z.unknown()),
    revisaoBase: z.number().int().min(0),
  })
  .strict();
export type AlterarRascunhoEntrada = z.infer<typeof alterarRascunhoSchema>;

export const conhecimentoSchema = z
  .object({
    vinculos: z.array(z.object({ baseId: uuid, revisaoId: uuid.optional() }).strict()).max(50),
    revisaoBase: z.number().int().min(0),
  })
  .strict();
export type ConhecimentoEntrada = z.infer<typeof conhecimentoSchema>;

/**
 * `consumo` (opcional): confirmação de excesso do teto de tokens por mensagem. O servidor recalcula a estimativa e confere
 * `estimativaConfirmada >= estimativa`; o número do navegador nunca é a verdade.
 */
export const publicarSchema = z
  .object({
    nota: z.string().max(2000),
    revisaoBase: z.number().int().min(0).optional(),
    consumo: z.object({ confirmarExcesso: z.boolean().optional(), estimativaConfirmada: z.number().int().min(0).max(1_000_000).optional() }).strict().optional(),
  })
  .strict();
export type PublicarEntrada = z.infer<typeof publicarSchema>;

/** `POST /agents/:id/token-estimate`: `rascunho` é um patch parcial NÃO salvo (mesmo formato do PATCH do rascunho). */
export const estimarConsumoSchema = z.object({ rascunho: z.record(z.string(), z.unknown()).optional() }).strict();
export type EstimarConsumoEntrada = z.infer<typeof estimarConsumoSchema>;

export const restaurarVersaoSchema = z.object({ confirmar: z.boolean().optional() }).strict();
export type RestaurarVersaoEntrada = z.infer<typeof restaurarVersaoSchema>;

export const compararSchema = z.object({ a: z.coerce.number().int().min(1), b: z.coerce.number().int().min(1) }).strict();
export type CompararEntrada = z.infer<typeof compararSchema>;
