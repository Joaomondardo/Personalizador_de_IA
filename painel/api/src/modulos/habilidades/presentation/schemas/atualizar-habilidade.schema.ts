import { z } from 'zod';

// `.strict()`: `implementada` (e qualquer outro campo) é recusado com "Campo não reconhecido".
export const atualizarHabilidadeSchema = z
  .object({
    habilitada: z.boolean().optional(),
    nome: z.string().trim().min(1).max(120).optional(),
    descricao: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Informe ao menos um campo para alterar.' });

export const chaveHabilidadeSchema = z.string().regex(/^[a-z0-9_]{1,60}$/, 'Chave inválida.');

export type AtualizarHabilidadeEntrada = z.infer<typeof atualizarHabilidadeSchema>;
