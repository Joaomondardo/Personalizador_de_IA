import { z } from 'zod';

/**
 * Corpo de `POST /auth/entrar`. Não passa pelo `PipeZod` (que responderia 400 com detalhes): qualquer
 * corpo fora do formato vira o mesmo 401 `ACESSO_INDISPONIVEL`, dentro do caso de uso.
 */
export const entrarSchema = z
  .object({
    company: z.string().min(1).max(64),
    exp: z.union([z.number().int(), z.string().regex(/^[1-9][0-9]{0,11}$/)]).optional(),
    nonce: z.string().max(64).optional(),
    sig: z.string().max(128).optional(),
    pessoaId: z.string().min(1).max(64).optional(),
    pessoaNome: z.string().min(1).max(80).optional(),
  })
  .strict();
export type EntrarDto = z.infer<typeof entrarSchema>;

const PADRAO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** O `company` do link é o uuid da conta, em minúsculas. `null` se não for um uuid. */
export function companyDaEntrada(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const chave = valor.trim().toLowerCase();
  return PADRAO_UUID.test(chave) ? chave : null;
}
