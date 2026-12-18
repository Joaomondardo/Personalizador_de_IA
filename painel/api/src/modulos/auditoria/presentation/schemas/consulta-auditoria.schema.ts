import { z } from 'zod';
import { decodificarCursor } from '../../domain/auditoria';

const data = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Data inválida.')
  .transform((v) => new Date(v));

export const consultaAuditoriaSchema = z.object({
  usuarioId: z.string().uuid().optional(),
  tenantId: z.string().uuid().optional(),
  tipo: z.string().min(1).max(80).optional(),
  desde: data.optional(),
  ate: data.optional(),
  limite: z.coerce.number().int().min(1).max(200).optional(),
  // Cursor adulterado ou de outra origem: 400 (e não reiniciar a listagem em silêncio nem estourar no banco).
  cursor: z
    .string()
    .max(200)
    .refine((c) => decodificarCursor(c) !== null, 'Cursor inválido.')
    .optional(),
});

export type ConsultaAuditoria = z.infer<typeof consultaAuditoriaSchema>;
