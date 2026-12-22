import { z } from 'zod';

export const idEmpresaSchema = z.string().uuid('Identificador inválido.');

export const cortarSchema = z.object({ assinatura: z.string().min(1).max(200) }).strict();
export type CortarDto = z.infer<typeof cortarSchema>;
