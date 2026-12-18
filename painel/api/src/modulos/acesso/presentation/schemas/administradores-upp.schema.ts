import { z } from 'zod';

/** Mesma regra do `CHECK` do banco: ASCII imprimível sem espaço nem `|`, de 1 a 64 caracteres (S6). */
export const PADRAO_PESSOA_ID = /^[!-{}~]{1,64}$/;
// eslint-disable-next-line no-control-regex
const SEM_CONTROLE = /^[^\u0000-\u001f\u007f-\u009f\u2028\u2029]*$/;

/** SEC-B8: recusa caracteres de formato (\p{Cf}: bidirecionais, largura zero, soft hyphen). Acentos e nomes comuns passam. */
const SEM_FORMATO = /^[^\p{Cf}]*$/u;
const MSG_SEM_FORMATO = 'Não use caracteres invisíveis ou de direção de texto.';
/** Conta por code point, como o `char_length` do CHECK do banco. */
const tamanho = (t: string) => [...t].length;

const pessoaId = z.string().regex(PADRAO_PESSOA_ID, 'Use de 1 a 64 caracteres ASCII, sem espaço nem "|".');
const motivo = z.string().trim().min(3).max(500).regex(SEM_CONTROLE, 'Não use caracteres de controle.').regex(SEM_FORMATO, MSG_SEM_FORMATO);
/**
 * SEC-B1: o rótulo vira `responsavel` nas operações da pessoa, e o CHECK do livro exige de 3 a 200 caracteres (code points).
 * Mínimo de 3 aqui evita conceder a quem depois não consegue conceder nem revogar.
 */
const rotulo = z
  .string()
  .trim()
  .regex(SEM_CONTROLE, 'Não use caracteres de controle.')
  .regex(SEM_FORMATO, MSG_SEM_FORMATO)
  .refine((t) => tamanho(t) >= 3, 'Use pelo menos 3 caracteres.')
  .refine((t) => tamanho(t) <= 80, 'Use no máximo 80 caracteres.');

/** Strict: campo a mais (`responsavel`, `papel`, `responsavelPessoaId`...) dá 400. O responsável vem do contexto, nunca do corpo (C2). */
export const concederMasterSchema = z
  .object({
    pessoaId,
    pessoaRotulo: rotulo,
    motivo,
  })
  .strict();
export type ConcederMasterCorpo = z.infer<typeof concederMasterSchema>;

export const revogarMasterSchema = z.object({ pessoaId, motivo }).strict();
export type RevogarMasterCorpo = z.infer<typeof revogarMasterSchema>;

export const historicoAdministradoresQuery = z.object({ cursor: z.string().regex(/^\d{1,18}$/, 'Cursor inválido.').optional() }).strict();
export type HistoricoAdministradoresQuery = z.infer<typeof historicoAdministradoresQuery>;
