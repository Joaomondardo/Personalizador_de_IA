import { z } from 'zod';

/**
 * Configuração das ações no agente: `config.habilidades.acoes`, um objeto por chave de habilidade (por exemplo, as equipes permitidas em
 * `transferir_para_equipe`). É o que o gateway lê do snapshot para resolver ids reais: o modelo nunca os envia. Fica em `compartilhado`
 * porque os dois construtores do snapshot (produção, no módulo agentes, e chat de teste, no módulo teste) precisam extrair do mesmo jeito.
 */
export type ConfigAcoes = Record<string, Record<string, unknown>>;

const ehRegistro = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Extrai `habilidades.acoes` de uma config (rascunho, versão descongelada ou snapshot de teste). Ausente, vazia ou torta: `{}`. */
export function configAcoesDe(config: unknown): ConfigAcoes {
  const habilidades = ehRegistro(config) ? config.habilidades : undefined;
  const acoes = ehRegistro(habilidades) ? habilidades.acoes : undefined;
  const saida: ConfigAcoes = {};
  if (!ehRegistro(acoes)) return saida;
  for (const [chave, valor] of Object.entries(acoes)) if (chave !== '__proto__' && ehRegistro(valor)) saida[chave] = { ...valor };
  return saida;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Esquemas da configuração de cada ação de atendimento. FONTE ÚNICA, em `compartilhado` porque quatro lugares precisam do mesmo
// formato e módulo não importa módulo: o patch do rascunho (perfis), a pendência de publicação e o compilador do prompt (agentes), e as
// regras do gateway (acoes). Ver contrato/README.md, seção 3.2.
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * Chaves de habilidade. Cada ação do agente é uma habilidade própria (liga/desliga e liberação por perfil separados):
 * `transferir_para_equipe`, `transferir_para_atendente`, `criar_card_crm`, `alterar_card_crm`, `anotar_card` e `marcar_resultado_card`.
 * As duas de transferência usam a mesma ação interna do gateway, `transferir_atendimento` (ver `acoes/domain/acao.ts`).
 */
export const HABILIDADE_TRANSFERIR_EQUIPE = 'transferir_para_equipe';
export const HABILIDADE_TRANSFERIR_ATENDENTE = 'transferir_para_atendente';
export const HABILIDADE_CONCLUIR = 'concluir_atendimento';
export const HABILIDADE_ATUALIZAR_CONTATO = 'atualizar_contato';
export const HABILIDADE_CRIAR_CARD = 'criar_card_crm';
export const HABILIDADE_ALTERAR_CARD = 'alterar_card_crm';
export const HABILIDADE_ANOTAR_CARD = 'anotar_card';
export const HABILIDADE_RESULTADO_CARD = 'marcar_resultado_card';
/** Só leitura, dos Gestores: números agregados do que os agentes de IA da empresa fizeram. */
export const HABILIDADE_LER_ATIVIDADE = 'ler_atividade_agentes';
/** Números do atendimento copiados do Uppchannel (Gestores, D4). */
export const HABILIDADE_LER_NUMEROS = 'ler_numeros_atendimento';

/** Habilidades de transferência e do CRM: uma por ação, cada uma com a sua ferramenta no motor e a sua regra no gateway. */
export const HABILIDADES_POR_ACAO: readonly string[] = [
  HABILIDADE_TRANSFERIR_EQUIPE,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_ANOTAR_CARD,
  HABILIDADE_RESULTADO_CARD,
];

/** Nomes das quatro ações do CRM (gateway e ferramentas do motor). */
export const ACOES_CRM = {
  criar: 'criar_card_crm',
  mover: 'alterar_card_crm',
  anotar: 'anotar_card',
  resultado: 'marcar_resultado_card',
} as const;
export type AcaoCrm = (typeof ACOES_CRM)[keyof typeof ACOES_CRM];

/**
 * Habilidades que TÊM configuração em `habilidades.acoes`. A configuração é um LIMITE OPCIONAL: ausente ou vazia, o agente pode usar qualquer
 * equipe, atendente, etiqueta, campo, painel, etapa e motivo da empresa (quem decide é o prompt); preenchida, só os itens da lista. Só o formato
 * é conferido na publicação. `anotar_card` não tem configuração.
 */
export const HABILIDADES_COM_CONFIG_DE_ACAO: readonly string[] = [
  HABILIDADE_TRANSFERIR_EQUIPE,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_CONCLUIR,
  HABILIDADE_ATUALIZAR_CONTATO,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_RESULTADO_CARD,
];

/**
 * Pesquisa de satisfação ao concluir: fora da v2 (SAU-1, decisão do João de 18/12; docs/especificacoes/dev-364-saudacao-e-pesquisa.md).
 * A conclusão manda sempre `csatSurveyRule: 'NEVER'` ao Uppchannel e a configuração do concluir não tem mais o campo `csat`.
 */
export const CSAT_PADRAO = 'NEVER' as const;
export type RegraCsat = typeof CSAT_PADRAO;

export const LIMITES_CONFIG_ACAO = {
  destinosMax: 20,
  etiquetasMax: 30,
  camposMax: 20,
  opcoesMax: 50,
  chaveMax: 40,
  idMax: 100,
  nomeMax: 120,
  opcaoMax: 100,
  etapasMax: 20,
  motivosPerdaMax: 30,
} as const;

/** Chave curta que o modelo escolhe (destino, etiqueta). snake_case, começa por letra. */
export const CHAVE_CONFIG_ACAO = /^[a-z][a-z0-9_]{0,39}$/;
/** Chave de campo personalizado no canal: o canal define o formato, então é mais frouxa. */
export const CHAVE_CAMPO_CANAL = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,59}$/;

const textoCurto = (max: number) => z.string().trim().min(1).max(max);

const etiquetaSchema = z
  .object({ chave: z.string().regex(CHAVE_CONFIG_ACAO), id: textoCurto(LIMITES_CONFIG_ACAO.idMax), nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax) })
  .strict();

const campoSchema = z
  .object({
    chave: z.string().regex(CHAVE_CAMPO_CANAL),
    nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax),
    tipo: z.enum(['texto', 'numero', 'opcao']),
    opcoes: z.array(textoCurto(LIMITES_CONFIG_ACAO.opcaoMax)).max(LIMITES_CONFIG_ACAO.opcoesMax).optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (c.tipo === 'opcao' && (!c.opcoes || c.opcoes.length === 0)) ctx.addIssue({ code: 'custom', path: ['opcoes'], message: 'campo do tipo opção precisa de opções' });
  });

function semChaveRepetida(itens: ReadonlyArray<{ chave: string }>, ctx: z.RefinementCtx, caminho: string): void {
  const vistas = new Set<string>();
  for (const [i, item] of itens.entries()) {
    if (vistas.has(item.chave)) ctx.addIssue({ code: 'custom', path: [caminho, i, 'chave'], message: 'chave repetida' });
    vistas.add(item.chave);
  }
}

/** Sem campos: `csat` saiu (SAU-1) e quem o enviar é recusado pelo `strict`. */
export const configConcluirSchema = z.object({}).strict();

export const configAtualizarContatoSchema = z
  .object({
    permitirNome: z.boolean().optional(),
    permitirEmail: z.boolean().optional(),
    permitirAnotacao: z.boolean().optional(),
    etiquetas: z.array(etiquetaSchema).max(LIMITES_CONFIG_ACAO.etiquetasMax).optional(),
    campos: z.array(campoSchema).max(LIMITES_CONFIG_ACAO.camposMax).optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    semChaveRepetida(c.etiquetas ?? [], ctx, 'etiquetas');
    semChaveRepetida(c.campos ?? [], ctx, 'campos');
  });

const painelCrmSchema = z.object({ id: textoCurto(LIMITES_CONFIG_ACAO.idMax), nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax) }).strict();

// ---------------------------------------------------------------------------------------------------------------------------------
// Transferência e CRM: uma habilidade por ação. Cada limite é opcional (ausente ou vazio = sem limite). Os esquemas são estritos:
// campo fora do formato é recusado na gravação do rascunho e vira pendência de publicação.
// ---------------------------------------------------------------------------------------------------------------------------------

const destinoPorTipoSchema = z
  .object({ chave: z.string().regex(CHAVE_CONFIG_ACAO), id: textoCurto(LIMITES_CONFIG_ACAO.idMax), nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax) })
  .strict();

/** `transferir_para_equipe` e `transferir_para_atendente`: `destinos` 0 a 20, todos do tipo da própria habilidade. Vazio ou ausente = qualquer um. */
export const configTransferirParaSchema = z
  .object({ destinos: z.array(destinoPorTipoSchema).max(LIMITES_CONFIG_ACAO.destinosMax).optional() })
  .strict()
  .superRefine((c, ctx) => semChaveRepetida(c.destinos ?? [], ctx, 'destinos'));

/** Etapa ou motivo de perda: mesma forma (chave, id, nome). */
const etapaPorHabilidadeSchema = z
  .object({ chave: z.string().regex(CHAVE_CONFIG_ACAO), id: textoCurto(LIMITES_CONFIG_ACAO.idMax), nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax) })
  .strict();

/** `criar_card_crm`: `{ painel?, etapas? }`. O limite só vale com painel E ao menos uma etapa. */
export const configCriarCardSchema = z
  .object({ painel: painelCrmSchema.optional(), etapas: z.array(etapaPorHabilidadeSchema).max(LIMITES_CONFIG_ACAO.etapasMax).optional() })
  .strict()
  .superRefine((c, ctx) => semChaveRepetida(c.etapas ?? [], ctx, 'etapas'));

/** `alterar_card_crm`: `{ etapas? }`, as etapas para as quais o agente pode mover o card. */
export const configAlterarCardSchema = z
  .object({ etapas: z.array(etapaPorHabilidadeSchema).max(LIMITES_CONFIG_ACAO.etapasMax).optional() })
  .strict()
  .superRefine((c, ctx) => semChaveRepetida(c.etapas ?? [], ctx, 'etapas'));

/**
 * `marcar_resultado_card`: `{ permitirGanho?, permitirPerdido?, motivos? }`. Os dois liberadores têm o nome do antigo (`resultado.permitirGanho` e
 * `resultado.permitirPerdido` do "Registrar no CRM"); ausente = liberado, então o padrão são os dois resultados. Os dois `false` é configuração
 * inválida (a habilidade ligada sem nenhum resultado). `motivos`: os motivos de perda permitidos. Restrição restaurada em 18/12/2026 (João).
 */
export const configResultadoCardSchema = z
  .object({
    permitirGanho: z.boolean().optional(),
    permitirPerdido: z.boolean().optional(),
    motivos: z.array(etapaPorHabilidadeSchema).max(LIMITES_CONFIG_ACAO.motivosPerdaMax).optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    semChaveRepetida(c.motivos ?? [], ctx, 'motivos');
    if (c.permitirGanho === false && c.permitirPerdido === false) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['permitirGanho'], message: 'Libere ao menos um resultado: ganho ou perdido.' });
    }
  });

export type EtiquetaConfig = z.infer<typeof etiquetaSchema>;
export type CampoConfig = z.infer<typeof campoSchema>;
export type ConfigConcluir = z.infer<typeof configConcluirSchema>;
export type ConfigAtualizarContato = z.infer<typeof configAtualizarContatoSchema>;
export type ConfigTransferirPara = z.infer<typeof configTransferirParaSchema>;
export type ConfigCriarCard = z.infer<typeof configCriarCardSchema>;
export type ConfigAlterarCard = z.infer<typeof configAlterarCardSchema>;
export type ConfigResultadoCard = z.infer<typeof configResultadoCardSchema>;

const SCHEMAS_POR_HABILIDADE: Readonly<Record<string, z.ZodTypeAny>> = {
  [HABILIDADE_TRANSFERIR_EQUIPE]: configTransferirParaSchema,
  [HABILIDADE_TRANSFERIR_ATENDENTE]: configTransferirParaSchema,
  [HABILIDADE_CONCLUIR]: configConcluirSchema,
  [HABILIDADE_ATUALIZAR_CONTATO]: configAtualizarContatoSchema,
  [HABILIDADE_CRIAR_CARD]: configCriarCardSchema,
  [HABILIDADE_ALTERAR_CARD]: configAlterarCardSchema,
  [HABILIDADE_RESULTADO_CARD]: configResultadoCardSchema,
};

/** O formato da entrada de uma habilidade conhecida confere? Habilidade sem esquema próprio: sempre `true` (vale só o formato genérico). */
export function formatoConfigAcaoValido(chave: string, valor: unknown): boolean {
  const esquema = SCHEMAS_POR_HABILIDADE[chave];
  return esquema ? esquema.safeParse(valor).success : true;
}

export const lerConfigConcluir = (valor: unknown): ConfigConcluir | null => {
  const r = configConcluirSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};
export const lerConfigAtualizarContato = (valor: unknown): ConfigAtualizarContato | null => {
  const r = configAtualizarContatoSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};

export const lerConfigTransferirPara = (valor: unknown): ConfigTransferirPara | null => {
  const r = configTransferirParaSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};
export const lerConfigCriarCard = (valor: unknown): ConfigCriarCard | null => {
  const r = configCriarCardSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};
export const lerConfigAlterarCard = (valor: unknown): ConfigAlterarCard | null => {
  const r = configAlterarCardSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};
export const lerConfigResultadoCard = (valor: unknown): ConfigResultadoCard | null => {
  const r = configResultadoCardSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};

/** `transferir_para_equipe` e `transferir_para_atendente` têm limite quando a lista de destinos não está vazia. */
export const transferirParaTemLimite = (c: ConfigTransferirPara): boolean => (c.destinos?.length ?? 0) > 0;

/** `criar_card_crm` tem limite só com painel E ao menos uma etapa: o card nasce nesse painel e numa dessas etapas. */
export const criarCardTemLimite = (c: ConfigCriarCard): boolean => c.painel !== undefined && (c.etapas?.length ?? 0) > 0;
export const alterarCardTemLimite = (c: ConfigAlterarCard): boolean => (c.etapas?.length ?? 0) > 0;
export const resultadoCardTemLimite = (c: ConfigResultadoCard): boolean => (c.motivos?.length ?? 0) > 0;

export type ResultadoCard = 'ganho' | 'perdido';
/** Resultados que a habilidade libera, na ordem fixa ganho, perdido. Ausente = liberado. */
export const resultadosLiberados = (c: ConfigResultadoCard): ResultadoCard[] =>
  [c.permitirGanho !== false && ('ganho' as const), c.permitirPerdido !== false && ('perdido' as const)].filter((r): r is ResultadoCard => r !== false);

/** O que o atualizar_contato pode mexer, segundo a configuração. Nada liberado = sem limite (qualquer dado, etiqueta e campo). */
export function algoLiberadoParaContato(c: ConfigAtualizarContato): boolean {
  return c.permitirNome === true || c.permitirEmail === true || c.permitirAnotacao === true || (c.etiquetas?.length ?? 0) > 0 || (c.campos?.length ?? 0) > 0;
}
export const contatoTemLimite = algoLiberadoParaContato;

export interface PendenciaConfigAcao {
  codigo: 'ACAO_CONFIGURACAO_INVALIDA';
  mensagem: string;
}

const MENSAGENS_INVALIDA: Readonly<Record<string, string>> = {
  [HABILIDADE_TRANSFERIR_EQUIPE]: 'A configuração da transferência para equipe está fora do formato. Revise as equipes permitidas.',
  [HABILIDADE_TRANSFERIR_ATENDENTE]: 'A configuração da transferência para atendente está fora do formato. Revise os atendentes permitidos.',
  [HABILIDADE_CONCLUIR]: 'A configuração da conclusão de atendimento está fora do formato.',
  [HABILIDADE_ATUALIZAR_CONTATO]: 'A configuração da atualização de contato está fora do formato. Revise os dados liberados.',
  [HABILIDADE_CRIAR_CARD]: 'A configuração de criar card no CRM está fora do formato. Revise o painel e as etapas.',
  [HABILIDADE_ALTERAR_CARD]: 'A configuração de mover card no CRM está fora do formato. Revise as etapas permitidas.',
  [HABILIDADE_RESULTADO_CARD]: 'A configuração de marcar o resultado do card está fora do formato. Revise os resultados liberados (ao menos um) e os motivos de perda permitidos.',
};

/**
 * Pendência de publicação da configuração de uma habilidade ATIVA (bloqueia testar e publicar). `null` = pode. A configuração é um limite
 * OPCIONAL: ausente ou vazia nunca bloqueia; só a configuração presente e fora do formato (`ACAO_CONFIGURACAO_INVALIDA`). Habilidade sem
 * configuração própria (consultar_base etc.) nunca tem pendência. A mensagem é para o cliente: sem valor da configuração.
 */
export function pendenciaDeConfigAcao(chave: string, valor: unknown): PendenciaConfigAcao | null {
  if (!HABILIDADES_COM_CONFIG_DE_ACAO.includes(chave)) return null;
  const ausente = valor === undefined || valor === null || (ehRegistro(valor) && Object.keys(valor).length === 0);
  if (ausente) return null;
  return formatoConfigAcaoValido(chave, valor) ? null : { codigo: 'ACAO_CONFIGURACAO_INVALIDA', mensagem: MENSAGENS_INVALIDA[chave]! };
}
