import { z } from 'zod';

const modeloSchema = z.object({
  id: z.string().trim().min(1).max(80),
  nome: z.string().trim().min(1).max(120),
  esforcos: z.array(z.enum(['low', 'medium', 'high'])).max(3).default([]),
  /** "Recomendado para formatar": só ordena o seletor do modelo de formatação (a Upp marca). */
  formatacao: z.boolean().optional(),
  /** "Oferecer ao cliente": o modelo vira um cartão na escolha simples do modelo. */
  oferecer: z.boolean().optional(),
  /** Uma linha "bom para" do cartão. */
  bomPara: z.string().trim().max(160).optional(),
  custo: z.enum(['baixo', 'medio', 'alto']).nullable().optional(),
});

const modelosSchema = z
  .array(modeloSchema)
  .min(1, 'Informe ao menos um modelo.')
  .max(30)
  .refine((ms) => new Set(ms.map((m) => m.id)).size === ms.length, { message: 'Há modelos com o mesmo id.' });

const faixaSchema = z.object({
  modelo: z.string().trim().min(1).max(80),
  esforco: z.enum(['low', 'medium', 'high']).nullable().default(null),
});

/** Tabela das 3 faixas (Econômica, Equilibrada, Avançada). `null` apaga a tabela. A conferência contra os modelos do provedor é no caso de uso. */
const faixasSchema = z.object({ economica: faixaSchema, equilibrada: faixaSchema, avancada: faixaSchema }).nullable();

const urlPrecosSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), { message: 'Informe um endereço http ou https.' });

const credencialSchema = z.string().trim().min(8, 'Use pelo menos 8 caracteres.').max(500);

/** Fase 1: só OpenAI. O provedor `demonstracao` nasce no seed e não é criado por aqui. */
export const criarProvedorSchema = z.object({
  nome: z.string().trim().min(1).max(120),
  tipo: z.enum(['openai']),
  credencial: credencialSchema,
  modelos: modelosSchema,
  faixas: faixasSchema.optional(),
  urlPrecos: urlPrecosSchema.default(''),
});

export const atualizarProvedorSchema = z
  .object({
    nome: z.string().trim().min(1).max(120).optional(),
    credencial: credencialSchema.optional(),
    ativo: z.boolean().optional(),
    modelos: modelosSchema.optional(),
    faixas: faixasSchema.optional(),
    urlPrecos: urlPrecosSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Informe ao menos um campo para alterar.' });

export const idProvedorSchema = z.string().uuid('Identificador inválido.');

export type CriarProvedorCorpo = z.infer<typeof criarProvedorSchema>;
export type AtualizarProvedorCorpo = z.infer<typeof atualizarProvedorSchema>;
