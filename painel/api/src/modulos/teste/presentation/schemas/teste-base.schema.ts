import { z } from 'zod';
import { PERGUNTA_BASE_MAX } from '../../domain/teste-base';

/** Corpo estrito: só `pergunta` (1 a 500 caracteres depois de tirar as pontas em branco). Vazia ou só espaços = 400, sem custo. */
export const perguntaBaseSchema = z.object({ pergunta: z.string().trim().min(1).max(PERGUNTA_BASE_MAX) }).strict();
export type PerguntaBaseEntrada = z.infer<typeof perguntaBaseSchema>;

export const idBaseSchema = z.string().uuid();
