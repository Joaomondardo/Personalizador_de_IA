import { z } from 'zod';
import { TETO_METODO_PERFIL } from '../../domain/campos';
import {
  LIMITE_RESPOSTA_MAXIMO,
  lerOpcoes,
  MAXIMO_INSTRUCAO_PERGUNTA,
  MAXIMO_ITENS_OBJETIVO,
  MAXIMO_OPCOES_PERGUNTA,
  MAXIMO_ORIENTACOES_CARD,
  MAXIMO_PERGUNTAS_OBJETIVO,
  MAXIMO_TEXTO_OPCAO,
  MAXIMO_TEXTO_PERGUNTA,
  normalizarObrigatorios,
  normalizarPergunta,
  SITUACOES_CATALOGO,
  TIPOS_PERGUNTA,
  validarCatalogo,
  validarSelos,
} from '../../domain/catalogo';
import type { DefinicaoPerfil } from '../../domain/perfil';
import { normalizarQuandoUsar, validarQuandoUsar } from '../../domain/quando-usar';
import { normalizarPadroes, validarDefinicaoPerfil } from '../../domain/services/definicao-perfil';

const regraSchema = z.object({
  id: z.string().trim().min(1).max(40),
  texto: z.string().trim().min(1).max(1000),
  visivelCliente: z.boolean(),
});

const textoCurto = z.string().trim().min(1).max(300);

// O que o tipo não usa é descartado ao normalizar (`normalizarPergunta`); a consistência por tipo é conferida em `validarCatalogo`.
// Condição simples do "obrigatório se" (PR T2): a resposta de uma pergunta, ou os objetivos escolhidos. Sem E/OU.
const respostaDaCondicao = z.object({ pergunta: z.string().trim().min(1).max(40), resposta: z.union([z.string().trim().min(1).max(40), z.boolean()]) });
const condicaoSchema = z.union([respostaDaCondicao, z.object({ objetivos: z.array(z.string().trim().min(1).max(40)).min(1).max(20) })]);

const perguntaSchema = z.object({
  id: z.string().trim().min(1).max(40),
  texto: z.string().trim().min(1).max(MAXIMO_TEXTO_PERGUNTA),
  tipo: z.enum(TIPOS_PERGUNTA),
  limite: z.number().int().min(1).max(LIMITE_RESPOSTA_MAXIMO).optional(),
  // Opção com id estável (21/12). Sem id (opção nova, ou o formato antigo, só o texto), recebe o próximo `op-N` livre.
  opcoes: z
    .array(z.union([z.string().trim().min(1).max(MAXIMO_TEXTO_OPCAO), z.object({ id: z.string().trim().min(1).max(40).optional(), texto: z.string().trim().min(1).max(MAXIMO_TEXTO_OPCAO) })]))
    .max(MAXIMO_OPCOES_PERGUNTA)
    .transform(lerOpcoes)
    .optional(),
  permiteOutro: z.boolean().optional(),
  instrucaoSim: z.string().trim().max(MAXIMO_INSTRUCAO_PERGUNTA).optional(),
  instrucaoNao: z.string().trim().max(MAXIMO_INSTRUCAO_PERGUNTA).optional(),
  maximo: z.number().int().min(1).max(MAXIMO_OPCOES_PERGUNTA + 1).optional(),
  obrigatoria: z.boolean().optional(),
  obrigatoriaSe: condicaoSchema.optional(),
  aviso: z.string().trim().max(MAXIMO_TEXTO_PERGUNTA).optional(),
});

const objetivoSchema = z.object({
  id: z.string().trim().min(1).max(40),
  titulo: z.string().trim().min(1).max(80),
  descricao: z.string().trim().max(500).default(''),
  perguntas: z.array(perguntaSchema).max(MAXIMO_PERGUNTAS_OBJETIVO).default([]),
  exemplos: z.array(textoCurto).max(MAXIMO_ITENS_OBJETIVO).default([]),
  exige: z.array(z.object({ campo: z.string().trim().min(1).max(60), se: respostaDaCondicao.optional() })).max(10).optional(),
});

const cardSchema = z.object({
  id: z.string().trim().min(1).max(40),
  titulo: z.string().trim().min(1).max(80),
  paraQueServe: z.string().trim().max(300).default(''),
  exemplo: z.string().trim().max(300).default(''),
  orientacoes: z.array(textoCurto).max(MAXIMO_ORIENTACOES_CARD).default([]),
  obrigatorio: z.boolean().default(false),
  obrigatorioSe: condicaoSchema.optional(),
});

const corpoBase = z.object({
  nome: z.string().trim().min(1).max(120),
  descricao: z.string().trim().max(500).default(''),
  funcao: z.string().trim().min(1).max(4000),
  metodo: z.string().trim().max(TETO_METODO_PERFIL).optional(),
  idioma: z.string().trim().min(1).max(60).default('português do Brasil'),
  regrasProtegidas: z.array(regraSchema).max(30),
  padroes: z.record(z.unknown()),
  permissoes: z.record(z.string()),
  habilidades: z.record(z.string()),
  limites: z.record(z.number()),
  ativo: z.boolean().default(true),
  situacaoCatalogo: z.enum(SITUACOES_CATALOGO).optional(),
  objetivos: z.array(objetivoSchema).optional(),
  obrigatorios: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
  cardsBase: z.array(cardSchema).max(10).optional(),
  // Os limites de tamanho e de quantidade ficam em `validarSelos` (uma regra só, com a mensagem de cada caso).
  selos: z.array(z.string().trim().max(200)).max(20).optional(),
  // O teto de cada texto fica em `validarQuandoUsar`.
  quandoUsar: z.record(z.string().max(5000)).optional(),
});

/**
 * Corpo de `POST /profiles` e `PUT /profiles/:id`. As regras do domínio (folhas, limites, regras
 * protegidas padrão, padrões dentro dos limites) entram como `superRefine`; o resultado já sai normalizado.
 */
export const definicaoPerfilSchema = corpoBase
  .superRefine((corpo, ctx) => {
    for (const p of validarDefinicaoPerfil(corpo as DefinicaoPerfil)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: p.campo.split('.'), message: p.mensagem });
    }
    for (const p of validarCatalogo(corpo)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: p.campo.split('.'), message: p.mensagem });
    }
    for (const p of validarQuandoUsar(corpo.quandoUsar ?? {})) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: p.campo.split('.'), message: p.mensagem });
    }
    for (const p of validarSelos(corpo.selos ?? [])) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: p.campo.split('.'), message: p.mensagem });
    }
  })
  .transform(
    (corpo): DefinicaoPerfil => ({
      ...(corpo as DefinicaoPerfil),
      padroes: normalizarPadroes(corpo.padroes),
      ...(corpo.objetivos !== undefined ? { objetivos: corpo.objetivos.map((o) => ({ ...o, perguntas: o.perguntas.map(normalizarPergunta) })) } : {}),
      ...(corpo.obrigatorios !== undefined ? { obrigatorios: normalizarObrigatorios(corpo.obrigatorios) } : {}),
      ...(corpo.quandoUsar !== undefined ? { quandoUsar: normalizarQuandoUsar(corpo.quandoUsar) } : {}),
    }),
  );

export const empresasDoPerfilSchema = z.object({
  todasEmpresas: z.boolean(),
  tenantIds: z.array(z.string().uuid('Identificador inválido.')).max(500),
});

export const idPerfilSchema = z.string().uuid('Identificador inválido.');

export type EmpresasDoPerfilCorpo = z.infer<typeof empresasDoPerfilSchema>;
