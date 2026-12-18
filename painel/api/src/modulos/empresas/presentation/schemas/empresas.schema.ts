import { z } from 'zod';
import { companyValido, normalizarCompany } from '../../domain/value-objects/company';

const texto = (max: number) => z.string().trim().max(max);

export const idSchema = z.string().uuid();

export const consultaEmpresasSchema = z.object({ busca: z.string().trim().max(120).optional() }).strict();

export const criarEmpresaSchema = z
  .object({
    /** uuid da conta da empresa no Uppchannel: vira `tenants.id` e o `company` das URLs. */
    company: z
      .string()
      .transform(normalizarCompany)
      .refine(companyValido, 'Informe o uuid da conta da empresa no Uppchannel.'),
    nome: z.string().trim().min(2).max(120),
    setor: texto(200).default(''),
    produtos: texto(5000).default(''),
    diferenciais: texto(2000).default(''),
    publicoAlvo: texto(1000).default(''),
  })
  .strict();
export type CriarEmpresaDto = z.infer<typeof criarEmpresaSchema>;

export const alterarAcessoSchema = z.object({ acessoHabilitado: z.boolean() }).strict();

export const alterarLimiteSchema = z.object({ limiteAgentes: z.number().int().min(0).max(10_000) }).strict();

/**
 * Rota de transição `/tenants/.../dados` (até o EMP-6). O horário de atendimento saiu (DEV-364): enviado, é recusado (400, campo desconhecido).
 * `nome` é o nome interno da conta: só a Upp altera (o cliente recebe 403 CAMPO_BLOQUEADO).
 */
export const alterarDadosSchema = z
  .object({
    nome: z.string().trim().min(2).max(120).optional(),
    setor: texto(200).optional(),
    produtos: texto(5000).optional(),
    diferenciais: texto(2000).optional(),
    publicoAlvo: texto(1000).optional(),
  })
  .strict();
export type AlterarDadosDto = z.infer<typeof alterarDadosSchema>;

export const integracaoSchema = z
  .object({
    /** Texto grava (cifrado); `null` remove; ausente mantém. */
    uppchannelToken: z.string().trim().min(8).max(500).nullable().optional(),
  })
  .strict();


