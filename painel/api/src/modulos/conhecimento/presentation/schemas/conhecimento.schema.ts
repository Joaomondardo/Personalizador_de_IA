import { z } from 'zod';
import { MENSAGEM_CARD_INVALIDO, normalizarCardId } from '../../domain/card-do-item';
import { TIPOS_BASE } from '../../domain/tipos';

const textoOpcional = (max: number) =>
  z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().max(max).optional());

export const criarBaseSchema = z.object({
  nome: z.string().trim().min(1).max(120),
  descricao: z.string().trim().max(500).default(''),
  tipo: z.enum(TIPOS_BASE),
});
export type CriarBaseEntrada = z.infer<typeof criarBaseSchema>;

export const atualizarBaseSchema = z
  .object({ nome: z.string().trim().min(1).max(120).optional(), descricao: z.string().trim().max(500).optional() })
  .refine((v) => v.nome !== undefined || v.descricao !== undefined, { message: 'Informe o nome ou a descrição.' });
export type AtualizarBaseEntrada = z.infer<typeof atualizarBaseSchema>;

/** `tipo=TODOS` (ou ausente) não filtra; `arquivadas=true` inclui as arquivadas junto das ativas. */
export const consultaBasesSchema = z.object({
  busca: textoOpcional(120),
  tipo: z.enum([...TIPOS_BASE, 'TODOS']).optional(),
  arquivadas: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export type ConsultaBasesEntrada = z.infer<typeof consultaBasesSchema>;

/** Datas `AAAA-MM-DD` opcionais; o caso de uso valida formato e janela. */

/** Card da base (E3) do item: id do card do agente do catálogo, ou vazio/`null` para item livre. Ausente: item livre ao adicionar; card mantido ao editar. */
const cardIdSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    // Ausente fica ausente: na edição, mantém o card do item.
    if (v === undefined) return undefined;
    const id = normalizarCardId(v);
    if (id === false) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: MENSAGEM_CARD_INVALIDO });
      return z.NEVER;
    }
    return id;
  });

export const linkSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  titulo: textoOpcional(200),
  cardId: cardIdSchema,
});
export type LinkEntrada = z.infer<typeof linkSchema>;

export const faqSchema = z.object({
  pergunta: z.string().trim().min(1).max(500),
  resposta: z.string().trim().min(1).max(5000),
  cardId: cardIdSchema,
});
export type FaqEntrada = z.infer<typeof faqSchema>;

/** Texto de produtos e serviços copiado do cadastro (DEV-363): o mesmo limite de lá. */
export const textoCopiadoSchema = z.object({ texto: z.string().trim().min(1).max(5000) }).strict();
export type TextoCopiadoEntrada = z.infer<typeof textoCopiadoSchema>;
