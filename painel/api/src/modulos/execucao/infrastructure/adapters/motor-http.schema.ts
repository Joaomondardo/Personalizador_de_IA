import { z } from 'zod';
import { type CodigoFalhaConsulta, type SaidaMotorConsultaBase } from '../../domain/consulta-base';
import { MAX_CARACTERES_PARTE, MAX_PARTES, type ResultadoFormatacao, type SaidaMotor } from '../../domain/execucao';

const inteiro = z.number().int().min(0);

/** Resposta de `POST /v1/executar` (contrato/README.md, seção 1). Campos fora do contrato são descartados. */
export const respostaMotorSchema = z.object({
  status: z.enum(['ok', 'falha']),
  resposta: z.string(),
  acoes: z.array(z.object({ acao: z.string(), sucesso: z.boolean(), simulada: z.boolean(), detalhe: z.string(), despedida: z.string().max(2000).nullish(), despedida_enviada: z.boolean().nullish() })),
  fontes: z.array(z.object({ tipo: z.enum(['documento', 'link', 'faq']), nome: z.string(), revisao: inteiro })),
  consumo: z.object({
    modelo: z.string(),
    tokens_entrada: inteiro,
    tokens_saida: inteiro,
    // Opcional: motor antigo não envia. Parte de `tokens_entrada` lida do cache de prefixo do provedor (só medição; o teto não a desconta).
    tokens_entrada_cache: inteiro.optional(),
    chamadas_modelo: inteiro,
    duracao_ms: inteiro,
  }),
  codigo_falha: z.enum(['limite_iteracoes', 'tempo_esgotado', 'teto_tokens', 'erro_provedor', 'erro_interno']).nullable(),
  demonstracao: z.boolean(),
  // Formatação (opcional: motor antigo não envia). Lidos sem derrubar a resposta; ver `lerFormatacao`.
  mensagens: z.unknown().optional(),
  formatacao: z.unknown().optional(),
  detalhes: z
    .object({
      // `cortado` opcional (só vem `true`; ausente = não cortado; motor antigo nunca envia).
      ferramentas: z.array(z.object({ nome: z.string(), argumentos: z.unknown(), resultado: z.unknown(), cortado: z.literal(true).optional() })),
      trechos: z.array(z.object({ fonte: z.string(), texto: z.string(), cortado: z.literal(true).optional() })),
    })
    .nullable()
    .optional(),
});

/** Resposta de `POST /v1/consultar-base` (contrato/README.md, seção 1.1). Campos fora do contrato são descartados (sem `.strict()`). */
export const respostaConsultaBaseSchema = z.object({
  status: z.enum(['ok', 'falha']),
  encontrou: z.boolean(),
  resposta: z.string(),
  trechos: z.array(
    z.object({
      item_id: z.string().min(1).nullable(),
      tipo: z.enum(['documento', 'link', 'faq']),
      nome: z.string(),
      texto: z.string(),
      similaridade: z.number().finite(),
      faixa: z.enum(['alta', 'media', 'baixa']),
      usado: z.boolean(),
    }),
  ),
  modelo_embedding: z.string().nullable(),
  consumo: z.object({ modelo: z.string(), tokens_entrada: inteiro, tokens_saida: inteiro, chamadas_modelo: inteiro, duracao_ms: inteiro }),
  codigo_falha: z.string().nullable(),
  demonstracao: z.boolean(),
});

const CODIGOS_FALHA_CONSULTA: readonly string[] = ['embedding_indisponivel', 'erro_provedor', 'tempo_esgotado', 'erro_interno'];

/** snake_case do contrato para camelCase do painel. Falha (`ZodError`) se a resposta sair do contrato. Código de falha desconhecido vira `erro_interno`. */
export function lerRespostaConsultaBase(corpo: unknown): SaidaMotorConsultaBase {
  const r = respostaConsultaBaseSchema.parse(corpo);
  if ((r.status === 'falha') !== (r.codigo_falha !== null)) throw new Error('status e codigo_falha incoerentes');
  const codigo = r.codigo_falha === null ? null : CODIGOS_FALHA_CONSULTA.includes(r.codigo_falha) ? (r.codigo_falha as CodigoFalhaConsulta) : 'erro_interno';
  return {
    status: r.status,
    encontrou: r.encontrou,
    resposta: r.resposta,
    trechos: r.trechos.map((t) => ({ itemId: t.item_id, tipo: t.tipo, nome: t.nome, texto: t.texto, similaridade: t.similaridade, faixa: t.faixa, usado: t.usado })),
    modeloEmbedding: r.modelo_embedding,
    consumo: {
      modelo: r.consumo.modelo,
      tokensEntrada: r.consumo.tokens_entrada,
      tokensSaida: r.consumo.tokens_saida,
      chamadasModelo: r.consumo.chamadas_modelo,
      duracaoMs: r.consumo.duracao_ms,
    },
    codigoFalha: codigo,
    demonstracao: r.demonstracao,
  };
}

export const respostaSaudeSchema = z.object({ status: z.string(), modo: z.string().optional() });

const STATUS_FORMATACAO = ['desligada', 'aplicada', 'ignorada', 'falhou'] as const;

/**
 * `mensagens` e `formatacao` nunca derrubam a resposta: qualquer anomalia descarta as mensagens e o painel envia `resposta` inteira.
 * Devolve `mensagens` só quando o status é `aplicada` e cada item é `{ tipo: 'texto', texto }` não vazio, até 4000 caracteres, de 1 a 6.
 */
export function lerFormatacao(brutoMensagens: unknown, brutaFormatacao: unknown): { mensagens: string[] | null; formatacao: ResultadoFormatacao | null } {
  const f = brutaFormatacao as { status?: unknown; motivo?: unknown } | null | undefined;
  const statusValido = typeof f?.status === 'string' && (STATUS_FORMATACAO as readonly string[]).includes(f.status);
  let formatacao: ResultadoFormatacao | null = statusValido
    ? { status: f!.status as ResultadoFormatacao['status'], motivo: typeof f?.motivo === 'string' && f.motivo.length > 0 && f.motivo.length <= 100 ? f.motivo : null }
    : null;
  if (brutoMensagens === undefined || brutoMensagens === null) return { mensagens: null, formatacao };
  const itens = brutoMensagens;
  const textos: string[] = [];
  let valido = Array.isArray(itens) && itens.length >= 1 && itens.length <= MAX_PARTES;
  if (valido) {
    for (const item of itens as unknown[]) {
      const i = item as { tipo?: unknown; texto?: unknown } | null;
      if (!i || i.tipo !== 'texto' || typeof i.texto !== 'string' || i.texto.trim().length === 0 || i.texto.length > MAX_CARACTERES_PARTE) {
        valido = false;
        break;
      }
      textos.push(i.texto);
    }
  }
  if (!valido || formatacao?.status !== 'aplicada') {
    // Mensagens sem status `aplicada`, ou fora dos limites: plano B, e o painel diz que a formatação não valeu.
    if (!valido) formatacao = { status: 'falhou', motivo: 'mensagens_invalidas' };
    return { mensagens: null, formatacao };
  }
  return { mensagens: textos, formatacao };
}

/** snake_case do contrato para camelCase do painel. Falha (`ZodError`) se a resposta sair do contrato. */
export function lerRespostaMotor(corpo: unknown): SaidaMotor {
  const r = respostaMotorSchema.parse(corpo);
  // Coerência mínima: falha sem código ou ok com código é resposta fora do contrato.
  if ((r.status === 'falha') !== (r.codigo_falha !== null)) throw new Error('status e codigo_falha incoerentes');
  const { mensagens, formatacao } = lerFormatacao(r.mensagens, r.formatacao);
  return {
    status: r.status,
    resposta: r.resposta,
    mensagens,
    formatacao,
    // `despedida_enviada` (`true` só em encerramento que falhou depois da despedida; `false` ou ausente = nada) vira `despedidaEnviada` só quando `true`; motor antigo nunca o envia.
    acoes: r.acoes.map(({ despedida_enviada: despedidaEnviada, ...acao }) => (despedidaEnviada ? { ...acao, despedidaEnviada: true as const } : acao)),
    fontes: r.fontes,
    consumo: {
      modelo: r.consumo.modelo,
      tokensEntrada: r.consumo.tokens_entrada,
      tokensSaida: r.consumo.tokens_saida,
      tokensEntradaCache: r.consumo.tokens_entrada_cache ?? 0,
      chamadasModelo: r.consumo.chamadas_modelo,
      duracaoMs: r.consumo.duracao_ms,
    },
    codigoFalha: r.codigo_falha,
    demonstracao: r.demonstracao,
    detalhes: r.detalhes
      ? {
          ferramentas: r.detalhes.ferramentas.map((f) => ({ nome: f.nome, argumentos: f.argumentos ?? null, resultado: f.resultado ?? null, ...(f.cortado ? { cortado: true as const } : {}) })),
          trechos: r.detalhes.trechos,
        }
      : null,
  };
}
