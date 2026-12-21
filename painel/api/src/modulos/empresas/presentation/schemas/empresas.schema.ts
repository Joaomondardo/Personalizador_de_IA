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
    // Setor, diferenciais e público-alvo da criação vão só para o rascunho dos dados da empresa (DEV-364, EMP-4).
    setor: texto(200).default(''),
    produtos: texto(5000).default(''),
    diferenciais: texto(2000).default(''),
    publicoAlvo: texto(1000).default(''),
  })
  .strict();
export type CriarEmpresaDto = z.infer<typeof criarEmpresaSchema>;

export const alterarAcessoSchema = z.object({ acessoHabilitado: z.boolean() }).strict();

/** Páginas de imagem e PDF escaneado por dia; zero desliga. O teto só evita erro de digitação. */
export const alterarLimiteVisaoSchema = z.object({ limitePaginasVisao: z.number().int().min(0).max(10_000) }).strict();


/**
 * Rota de transição `/tenants/.../dados`. Desde o EMP-4 (DEV-364) só aceita o nome interno da conta (só a Upp altera; o cliente recebe
 * 403 CAMPO_BLOQUEADO) e produtos e serviços (fica em `tenants` até a E3). Horário, setor, diferenciais e público-alvo são recusados
 * (400, campo desconhecido): vivem nos dados da empresa.
 */
export const alterarDadosSchema = z
  .object({
    nome: z.string().trim().min(2).max(120).optional(),
    produtos: texto(5000).optional(),
  })
  .strict();
export type AlterarDadosDto = z.infer<typeof alterarDadosSchema>;

export const integracaoSchema = z
  .object({
    /** Texto grava (cifrado); `null` remove; ausente mantém. */
    uppchannelToken: z.string().trim().min(8).max(500).nullable().optional(),
  })
  .strict();

// ---- dados da empresa com rascunho e versões (DEV-364, EMP-3) ----

const revisaoBase = z.number().int().min(0);

/**
 * Horário de funcionamento (Frente H, item 1): sete dias, de segunda a domingo; cada um aberto ou fechado e com até 2 períodos.
 * Aqui só a forma (tipos e tamanhos); as regras (passos de 15 min, fim depois do início, sem sobrepor) são do domínio, com erro por campo.
 * `null` limpa o horário (não informado).
 */
const horaSchema = z.string().max(5);
export const horarioEmpresaSchema = z
  .object({
    dias: z
      .array(z.object({ aberto: z.boolean(), periodos: z.array(z.object({ inicio: horaSchema, fim: horaSchema }).strict()).max(4) }).strict())
      .length(7),
  })
  .strict();

/**
 * Canais de contato (Frente H, item 2): todos opcionais, cada um no seu campo. Aqui só a forma e um teto de tamanho; o formato (telefone com
 * DDD, e-mail, links, UF, CEP) é conferido no domínio, com erro por campo. `null` limpa todos.
 */
const canal = z.string().max(300).optional();
export const canaisEmpresaSchema = z
  .object({
    telefone: canal,
    whatsapp: canal,
    email: canal,
    site: canal,
    endereco: z.object({ rua: canal, numero: canal, complemento: canal, bairro: canal, cidade: canal, uf: canal, cep: canal }).strict().optional(),
    instagram: canal,
    facebook: canal,
    tiktok: canal,
    linkedin: canal,
    outras: z.array(z.object({ nome: canal, link: canal }).strict()).max(10).optional(),
  })
  .strict();

/**
 * Teto de tamanho dos textos do rascunho, só para a forma do pedido. O limite de cada campo (`LIMITES_DADOS_EMPRESA`) é conferido no
 * domínio (`prepararPatchRascunho`), junto com o CNPJ, o horário e os canais: assim quem erra em mais de um lugar recebe tudo numa
 * resposta só (QA de 19/12). É o mesmo arranjo dos canais (teto aqui, formato e limite no domínio).
 */
export const TETO_TEXTO_EMPRESA = 20_000;
const textoDoRascunho = texto(TETO_TEXTO_EMPRESA).optional();

/** Grava só os campos enviados no rascunho. `revisaoBase` é a revisão que a tela leu (recusa 409 se outra pessoa gravou depois). */
export const salvarRascunhoEmpresaSchema = z
  .object({
    revisaoBase,
    razaoSocial: textoDoRascunho,
    nomeFantasia: textoDoRascunho,
    /** Com ou sem máscara; o servidor confere e guarda normalizado. Vazio limpa. */
    cnpj: textoDoRascunho,
    setor: textoDoRascunho,
    diferenciais: textoDoRascunho,
    publicoAlvo: textoDoRascunho,
    horario: horarioEmpresaSchema.nullable().optional(),
    canais: canaisEmpresaSchema.nullable().optional(),
  })
  .strict();
export type SalvarRascunhoEmpresaDto = z.infer<typeof salvarRascunhoEmpresaSchema>;

/** A nota é conferida no caso de uso (obrigatória, até 280), com erro por campo. */
export const publicarEmpresaSchema = z.object({ nota: z.string().max(2000), revisaoBase: revisaoBase.optional() }).strict();
export type PublicarEmpresaDto = z.infer<typeof publicarEmpresaSchema>;

export const restaurarEmpresaSchema = z.object({ confirmar: z.boolean().optional(), revisaoBase: revisaoBase.optional() }).strict();
export type RestaurarEmpresaDto = z.infer<typeof restaurarEmpresaSchema>;

export const descartarEmpresaSchema = z.object({ revisaoBase: revisaoBase.optional() }).strict();

/** `GET .../empresa/versions/compare?a=&b=` (HIS-3): o mesmo formato da comparação do agente. */
export const compararVersoesEmpresaSchema = z.object({ a: z.coerce.number().int().min(1), b: z.coerce.number().int().min(1) }).strict();
export type CompararVersoesEmpresaDto = z.infer<typeof compararVersoesEmpresaSchema>;
export type DescartarEmpresaDto = z.infer<typeof descartarEmpresaSchema>;

export const numeroVersaoSchema = z.coerce.number().int().min(1).max(2_147_483_647);
