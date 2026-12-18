import { z } from 'zod';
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
export const consultaUsoVisaoSchema = z.object({ de: z.string().max(10).optional(), ate: z.string().max(10).optional() }).strict();
export type ConsultaUsoVisaoEntrada = z.infer<typeof consultaUsoVisaoSchema>;

export const linkSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  titulo: textoOpcional(200),
});
export type LinkEntrada = z.infer<typeof linkSchema>;

export const faqSchema = z.object({
  pergunta: z.string().trim().min(1).max(500),
  resposta: z.string().trim().min(1).max(5000),
});
export type FaqEntrada = z.infer<typeof faqSchema>;
