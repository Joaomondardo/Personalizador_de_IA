import { z } from 'zod';

/**
 * Configuração das ações no agente: `config.habilidades.acoes`, um objeto por chave de habilidade (por exemplo, a equipe de destino de
 * `transferir_atendimento`). É o que o gateway lê do snapshot para resolver ids reais: o modelo nunca os envia. Fica em `compartilhado`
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
// Esquemas da configuração de cada ação de atendimento (13/12/2026). FONTE ÚNICA, em `compartilhado` porque quatro lugares precisam do mesmo
// formato e módulo não importa módulo: o patch do rascunho (perfis), a pendência de publicação e o compilador do prompt (agentes), e as
// regras do gateway (acoes). Ver contrato/README.md, seção 3.2.
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * Chaves de habilidade. Desde 15/12/2026 cada ação do agente é uma habilidade própria (liga/desliga e liberação por perfil separados):
 * `transferir_para_equipe`, `transferir_para_atendente`, `criar_card_crm`, `alterar_card_crm`, `anotar_card` e `marcar_resultado_card`.
 * `HABILIDADE_TRANSFERIR` (`transferir_atendimento`) e o sentido antigo de `HABILIDADE_CRM` ("Registrar no CRM": uma habilidade que libera as
 * quatro ações) existem só nas versões JÁ PUBLICADAS, que continuam valendo como foram publicadas (ver `acoesPorHabilidade` no snapshot).
 */
export const HABILIDADE_TRANSFERIR = 'transferir_atendimento';
export const HABILIDADE_TRANSFERIR_EQUIPE = 'transferir_para_equipe';
export const HABILIDADE_TRANSFERIR_ATENDENTE = 'transferir_para_atendente';
export const HABILIDADE_CONCLUIR = 'concluir_atendimento';
export const HABILIDADE_ATUALIZAR_CONTATO = 'atualizar_contato';
/** Legado: "Registrar no CRM" liberava as quatro ações. No formato novo a chave é só a de "Criar card no CRM". */
export const HABILIDADE_CRM = 'criar_card_crm';
export const HABILIDADE_CRIAR_CARD = 'criar_card_crm';
export const HABILIDADE_ALTERAR_CARD = 'alterar_card_crm';
export const HABILIDADE_ANOTAR_CARD = 'anotar_card';
export const HABILIDADE_RESULTADO_CARD = 'marcar_resultado_card';

/**
 * Habilidades RETIRADAS (16/12/2026): existem só nas versões já publicadas, que seguem executando como foram publicadas. Não aparecem em
 * nenhuma listagem (catálogo, perfis, empresa, editor), não se gravam em perfil nem em rascunho e, num rascunho que ainda as traga, são
 * ignoradas (sem pendência, fora do manifesto novo). A ação interna `transferir_atendimento` do gateway NÃO é retirada: as habilidades novas a usam.
 * FONTE ÚNICA da lista: `HABILIDADES_RETIRADAS` (agentes) a reexporta.
 */
export const HABILIDADES_RETIRADAS: readonly string[] = [HABILIDADE_TRANSFERIR];

export const ehHabilidadeRetirada = (chave: string): boolean => HABILIDADES_RETIRADAS.includes(chave);

/** Mapa por chave (nível do perfil, configuração de ação) sem as chaves retiradas. Devolve o mesmo objeto se não havia o que tirar. */
export function semChavesRetiradas<T>(mapa: Record<string, T>): Record<string, T> {
  if (!HABILIDADES_RETIRADAS.some((c) => Object.hasOwn(mapa, c))) return mapa;
  return Object.fromEntries(Object.entries(mapa).filter(([c]) => !ehHabilidadeRetirada(c)));
}

/**
 * `habilidades` de uma config ({ ativas, acoes? }) sem as chaves retiradas em `ativas` e em `acoes`. Valor que não tem o formato esperado volta
 * como veio. Devolve o MESMO objeto quando não havia o que tirar (o chamador compara por referência para saber se mudou).
 */
export function semHabilidadesRetiradas<T>(habilidades: T): T {
  if (!ehRegistro(habilidades)) return habilidades;
  const ativas = habilidades.ativas;
  const acoes = habilidades.acoes;
  const temAtiva = Array.isArray(ativas) && ativas.some((c) => typeof c === 'string' && ehHabilidadeRetirada(c));
  const acoesLimpas = ehRegistro(acoes) ? semChavesRetiradas(acoes) : acoes;
  if (!temAtiva && acoesLimpas === acoes) return habilidades;
  const ativasLimpas = temAtiva ? (ativas as unknown[]).filter((c) => !(typeof c === 'string' && ehHabilidadeRetirada(c))) : ativas;
  return { ...habilidades, ...(ativas !== undefined ? { ativas: ativasLimpas } : {}), ...(acoes !== undefined ? { acoes: acoesLimpas } : {}) } as T;
}

/**
 * Restauração de versão antiga: troca `transferir_atendimento` (equipe e atendente juntos) pelas duas habilidades novas, como a migração 0032.
 * Sem destinos liga as duas, sem limite; com destinos liga só o tipo que tem destino e reparte a lista por `tipo` (o campo `tipo` e `quandoUsar`
 * saem). Habilidade nova que já estava ligada fica como está. Depois disso a chave antiga sai de `ativas` e de `acoes`.
 */
export function converterHabilidadesRetiradas<T>(habilidades: T): T {
  if (!ehRegistro(habilidades) || !Array.isArray(habilidades.ativas) || !habilidades.ativas.includes(HABILIDADE_TRANSFERIR)) return semHabilidadesRetiradas(habilidades);
  const acoes: Record<string, Record<string, unknown>> = ehRegistro(habilidades.acoes) ? { ...(habilidades.acoes as Record<string, Record<string, unknown>>) } : {};
  const ativas = [...(habilidades.ativas as unknown[])];
  const antigos = ehRegistro(acoes[HABILIDADE_TRANSFERIR]) ? acoes[HABILIDADE_TRANSFERIR].destinos : undefined;
  const destinos = Array.isArray(antigos) ? antigos.filter(ehRegistro) : [];
  const porTipo = (tipo: string) => destinos.filter((d) => d.tipo === tipo).map(({ tipo: _t, quandoUsar: _q, ...resto }) => resto);
  for (const [chave, tipo] of [[HABILIDADE_TRANSFERIR_EQUIPE, 'equipe'], [HABILIDADE_TRANSFERIR_ATENDENTE, 'atendente']] as const) {
    const lista = porTipo(tipo);
    const liga = destinos.length === 0 || lista.length > 0;
    if (!liga || ativas.includes(chave)) continue;
    ativas.push(chave);
    if (lista.length > 0) acoes[chave] = { destinos: lista };
  }
  return semHabilidadesRetiradas({ ...habilidades, ativas, ...(Object.keys(acoes).length ? { acoes } : {}) } as T);
}

/**
 * Restauração de versão antiga (publicada antes de 15/12/2026, quando "Registrar no CRM" liberava as quatro ações): `criar_card_crm` ligada vira as
 * quatro habilidades, como a transferência vira equipe e atendente. Só se aplica a versão do formato antigo; o chamador decide isso. Regras:
 *  - A configuração legada diz o que a versão permitia. SEM `painel` (sem limite) as quatro ações valem. COM `painel` só vale o que o legado ligava:
 *    mover com `permitirMover`, anotar com `permitirAnotar`, marcar resultado com `resultado.permitirGanho` ou `permitirPerdido` (criar sempre).
 *  - `liberada(chave)` diz se o perfil do agente libera a habilidade: a que o perfil não libera não é ligada.
 *  - Habilidade nova que já estava ligada não é sobrescrita. Configuração: `criar_card_crm` perde os campos legados (como na migração 0032),
 *    `alterar_card_crm` recebe as etapas do legado e `marcar_resultado_card` os motivos de perda, sem `quandoUsar`.
 * Devolve o MESMO objeto quando não há o que converter.
 */
export function converterCrmLegado<T>(habilidades: T, liberada: (chave: string) => boolean): T {
  if (!ehRegistro(habilidades) || !Array.isArray(habilidades.ativas) || !habilidades.ativas.includes(HABILIDADE_CRIAR_CARD)) return habilidades;
  const acoes: Record<string, unknown> = ehRegistro(habilidades.acoes) ? { ...habilidades.acoes } : {};
  const legado = ehRegistro(acoes[HABILIDADE_CRIAR_CARD]) ? acoes[HABILIDADE_CRIAR_CARD] : {};
  const limitado = ehRegistro(legado.painel);
  const resultado = ehRegistro(legado.resultado) ? legado.resultado : {};
  const semQuandoUsar = (lista: unknown): Array<Record<string, unknown>> =>
    (Array.isArray(lista) ? lista : []).filter(ehRegistro).map(({ quandoUsar: _q, ...resto }) => resto);
  const etapas = semQuandoUsar(legado.etapas);
  const motivos = semQuandoUsar(resultado.motivos);
  const ativas = [...(habilidades.ativas as unknown[])];
  const ligar = (chave: string, ligadaNoLegado: boolean, config: Record<string, unknown> | null): void => {
    if (!ligadaNoLegado || ativas.includes(chave) || !liberada(chave)) return;
    ativas.push(chave);
    if (config && Object.keys(config).length > 0 && !(chave in acoes)) acoes[chave] = config;
  };
  ligar(HABILIDADE_ALTERAR_CARD, !limitado || legado.permitirMover === true, limitado && etapas.length > 0 ? { etapas } : null);
  ligar(HABILIDADE_ANOTAR_CARD, !limitado || legado.permitirAnotar === true, null);
  ligar(HABILIDADE_RESULTADO_CARD, !limitado || resultado.permitirGanho === true || resultado.permitirPerdido === true, limitado && motivos.length > 0 ? { motivos } : null);
  const { permitirMover: _m, permitirAnotar: _a, resultado: _r, quandoUsar: _q, tipo: _t, ...criar } = legado;
  if (ehRegistro(acoes[HABILIDADE_CRIAR_CARD])) acoes[HABILIDADE_CRIAR_CARD] = criar;
  return { ...habilidades, ativas, acoes } as T;
}

/** Habilidades do formato novo (uma por ação). Quando alguma está ligada o manifesto leva `acoes_por_habilidade: true`. */
export const HABILIDADES_POR_ACAO: readonly string[] = [
  HABILIDADE_TRANSFERIR_EQUIPE,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_ANOTAR_CARD,
  HABILIDADE_RESULTADO_CARD,
];

/** Nomes das quatro ações do CRM (gateway e ferramentas do motor). Os três primeiros já estavam no índice de idempotência (migração 0028). */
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
  HABILIDADE_TRANSFERIR,
  HABILIDADE_TRANSFERIR_EQUIPE,
  HABILIDADE_TRANSFERIR_ATENDENTE,
  HABILIDADE_CONCLUIR,
  HABILIDADE_ATUALIZAR_CONTATO,
  HABILIDADE_CRIAR_CARD,
  HABILIDADE_ALTERAR_CARD,
  HABILIDADE_RESULTADO_CARD,
];

export const REGRAS_CSAT = ['INTERACTION_ONLY', 'ALWAYS', 'NEVER'] as const;
export type RegraCsat = (typeof REGRAS_CSAT)[number];
export const CSAT_PADRAO: RegraCsat = 'INTERACTION_ONLY';

export const LIMITES_CONFIG_ACAO = {
  destinosMax: 20,
  etiquetasMax: 30,
  camposMax: 20,
  opcoesMax: 50,
  chaveMax: 40,
  idMax: 100,
  nomeMax: 120,
  quandoUsarMax: 200,
  opcaoMax: 100,
  etapasMax: 20,
  motivosPerdaMax: 30,
} as const;

/** Chave curta que o modelo escolhe (destino, etiqueta). snake_case, começa por letra. */
export const CHAVE_CONFIG_ACAO = /^[a-z][a-z0-9_]{0,39}$/;
/** Chave de campo personalizado no canal: o canal define o formato, então é mais frouxa. */
export const CHAVE_CAMPO_CANAL = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,59}$/;

const textoCurto = (max: number) => z.string().trim().min(1).max(max);

const destinoSchema = z
  .object({
    chave: z.string().regex(CHAVE_CONFIG_ACAO),
    tipo: z.enum(['equipe', 'atendente']),
    id: textoCurto(LIMITES_CONFIG_ACAO.idMax),
    nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax),
    quandoUsar: z.string().max(LIMITES_CONFIG_ACAO.quandoUsarMax).optional(),
  })
  .strict();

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

/** LEGADO (`transferir_atendimento`, versões publicadas): lista de destinos de 0 a 20, opcional. Vazia ou ausente = sem limite (qualquer equipe ou atendente). */
export const configTransferirSchema = z
  .object({ destinos: z.array(destinoSchema).max(LIMITES_CONFIG_ACAO.destinosMax).optional() })
  .strict()
  .superRefine((c, ctx) => semChaveRepetida(c.destinos ?? [], ctx, 'destinos'));

export const configConcluirSchema = z.object({ csat: z.enum(REGRAS_CSAT).optional() }).strict();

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

const etapaCrmSchema = z
  .object({
    chave: z.string().regex(CHAVE_CONFIG_ACAO),
    id: textoCurto(LIMITES_CONFIG_ACAO.idMax),
    nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax),
    quandoUsar: z.string().max(LIMITES_CONFIG_ACAO.quandoUsarMax).optional(),
  })
  .strict();

const motivoPerdaSchema = z
  .object({ chave: z.string().regex(CHAVE_CONFIG_ACAO), id: textoCurto(LIMITES_CONFIG_ACAO.idMax), nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax) })
  .strict();

/**
 * LEGADO ("Registrar no CRM", versões publicadas antes de 15/12/2026). Tudo opcional. SEM `painel` não há limite: as quatro ações ficam livres, com qualquer painel, etapa e motivo da empresa.
 * COM `painel` há limite: só esse painel; `etapas` e `resultado.motivos`, quando preenchidos, restringem etapas e motivos (vazios = qualquer
 * um do painel). Nesse caso mover, anotar, ganho e perdido vêm DESLIGADOS (ausente = não). Em versões antigas a PRIMEIRA etapa da lista é a
 * etapa de entrada: o card nasce nela quando o modelo não informa a etapa.
 */
export const configRegistrarCrmSchema = z
  .object({
    painel: painelCrmSchema.optional(),
    etapas: z.array(etapaCrmSchema).max(LIMITES_CONFIG_ACAO.etapasMax).optional(),
    permitirMover: z.boolean().optional(),
    permitirAnotar: z.boolean().optional(),
    resultado: z
      .object({
        permitirGanho: z.boolean().optional(),
        permitirPerdido: z.boolean().optional(),
        motivos: z.array(motivoPerdaSchema).max(LIMITES_CONFIG_ACAO.motivosPerdaMax).optional(),
      })
      .strict()
      .superRefine((r, ctx) => semChaveRepetida(r.motivos ?? [], ctx, 'motivos'))
      .optional(),
  })
  .strict()
  .superRefine((c, ctx) => semChaveRepetida(c.etapas ?? [], ctx, 'etapas'));

// ---------------------------------------------------------------------------------------------------------------------------------
// Formato por habilidade (15/12/2026). Cada limite é opcional (ausente ou vazio = sem limite). Os esquemas NÃO são estritos de propósito:
// campos de formatos antigos (`tipo` e `quandoUsar` nos destinos, `permitirMover`, `permitirAnotar` e `resultado` em `criar_card_crm`, `quandoUsar`
// nas etapas) continuam aceitos em rascunhos e versões já gravados e só deixam de ter efeito. O que importa (id, nome, chave) segue conferido.
// ---------------------------------------------------------------------------------------------------------------------------------

const destinoPorTipoSchema = z.object({
  chave: z.string().regex(CHAVE_CONFIG_ACAO),
  id: textoCurto(LIMITES_CONFIG_ACAO.idMax),
  nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax),
});

/** `transferir_para_equipe` e `transferir_para_atendente`: `destinos` 0 a 20, todos do tipo da própria habilidade. Vazio ou ausente = qualquer um. */
export const configTransferirParaSchema = z
  .object({ destinos: z.array(destinoPorTipoSchema).max(LIMITES_CONFIG_ACAO.destinosMax).optional() })
  .superRefine((c, ctx) => semChaveRepetida(c.destinos ?? [], ctx, 'destinos'));

/** Etapa ou motivo de perda do formato novo: mesma forma (chave, id, nome). */
const etapaPorHabilidadeSchema = z.object({
  chave: z.string().regex(CHAVE_CONFIG_ACAO),
  id: textoCurto(LIMITES_CONFIG_ACAO.idMax),
  nome: textoCurto(LIMITES_CONFIG_ACAO.nomeMax),
});

/** `criar_card_crm`: `{ painel?, etapas? }`. O limite só vale com painel E ao menos uma etapa. */
export const configCriarCardSchema = z
  .object({ painel: painelCrmSchema.optional(), etapas: z.array(etapaPorHabilidadeSchema).max(LIMITES_CONFIG_ACAO.etapasMax).optional() })
  .superRefine((c, ctx) => semChaveRepetida(c.etapas ?? [], ctx, 'etapas'));

/** `alterar_card_crm`: `{ etapas? }`, as etapas para as quais o agente pode mover o card. */
export const configAlterarCardSchema = z
  .object({ etapas: z.array(etapaPorHabilidadeSchema).max(LIMITES_CONFIG_ACAO.etapasMax).optional() })
  .superRefine((c, ctx) => semChaveRepetida(c.etapas ?? [], ctx, 'etapas'));

/** `marcar_resultado_card`: `{ motivos? }`, os motivos de perda permitidos. Ganho e perdido ficam sempre permitidos com a habilidade ligada. */
export const configResultadoCardSchema = z
  .object({ motivos: z.array(etapaPorHabilidadeSchema).max(LIMITES_CONFIG_ACAO.motivosPerdaMax).optional() })
  .superRefine((c, ctx) => semChaveRepetida(c.motivos ?? [], ctx, 'motivos'));

export type DestinoTransferencia = z.infer<typeof destinoSchema>;
export type EtiquetaConfig = z.infer<typeof etiquetaSchema>;
export type CampoConfig = z.infer<typeof campoSchema>;
export type ConfigTransferir = z.infer<typeof configTransferirSchema>;
export type ConfigConcluir = z.infer<typeof configConcluirSchema>;
export type ConfigAtualizarContato = z.infer<typeof configAtualizarContatoSchema>;
export type EtapaCrm = z.infer<typeof etapaCrmSchema>;
export type MotivoPerdaCrm = z.infer<typeof motivoPerdaSchema>;
export type ConfigRegistrarCrm = z.infer<typeof configRegistrarCrmSchema>;
export type ConfigTransferirPara = z.infer<typeof configTransferirParaSchema>;
export type ConfigCriarCard = z.infer<typeof configCriarCardSchema>;
export type ConfigAlterarCard = z.infer<typeof configAlterarCardSchema>;
export type ConfigResultadoCard = z.infer<typeof configResultadoCardSchema>;

const SCHEMAS_POR_HABILIDADE: Readonly<Record<string, z.ZodTypeAny>> = {
  [HABILIDADE_TRANSFERIR]: configTransferirSchema,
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

export const lerConfigTransferir = (valor: unknown): ConfigTransferir | null => {
  const r = configTransferirSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};
export const lerConfigConcluir = (valor: unknown): ConfigConcluir | null => {
  const r = configConcluirSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};
export const lerConfigAtualizarContato = (valor: unknown): ConfigAtualizarContato | null => {
  const r = configAtualizarContatoSchema.safeParse(valor ?? {});
  return r.success ? r.data : null;
};

export const lerConfigRegistrarCrm = (valor: unknown): ConfigRegistrarCrm | null => {
  const r = configRegistrarCrmSchema.safeParse(valor ?? {});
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

/** Transferir (legado) tem limite quando a lista de destinos não está vazia. */
export const transferirTemLimite = (c: ConfigTransferir): boolean => (c.destinos?.length ?? 0) > 0;
/** `transferir_para_equipe` e `transferir_para_atendente` têm limite quando a lista de destinos não está vazia. */
export const transferirParaTemLimite = (c: ConfigTransferirPara): boolean => (c.destinos?.length ?? 0) > 0;

/** CRM legado tem limite quando há painel escolhido. Sem painel as quatro ações ficavam livres (qualquer painel, etapa e motivo). */
export const crmTemLimite = (c: ConfigRegistrarCrm): boolean => c.painel !== undefined;
/** `criar_card_crm` (formato novo) tem limite só com painel E ao menos uma etapa: o card nasce nesse painel e numa dessas etapas. */
export const criarCardTemLimite = (c: ConfigCriarCard): boolean => c.painel !== undefined && (c.etapas?.length ?? 0) > 0;
export const alterarCardTemLimite = (c: ConfigAlterarCard): boolean => (c.etapas?.length ?? 0) > 0;
export const resultadoCardTemLimite = (c: ConfigResultadoCard): boolean => (c.motivos?.length ?? 0) > 0;

/** O que o atualizar_contato pode mexer, segundo a configuração. Nada liberado = sem limite (qualquer dado, etiqueta e campo). */
export function algoLiberadoParaContato(c: ConfigAtualizarContato): boolean {
  return c.permitirNome === true || c.permitirEmail === true || c.permitirAnotacao === true || (c.etiquetas?.length ?? 0) > 0 || (c.campos?.length ?? 0) > 0;
}
export const contatoTemLimite = algoLiberadoParaContato;

export interface PendenciaConfigAcao {
  /** `ACAO_SEM_CONFIGURACAO` não é mais emitido (a configuração virou limite opcional); fica no tipo para quem ainda o conhece. */
  codigo: 'ACAO_SEM_CONFIGURACAO' | 'ACAO_CONFIGURACAO_INVALIDA';
  mensagem: string;
}

const MENSAGENS_INVALIDA: Readonly<Record<string, string>> = {
  [HABILIDADE_TRANSFERIR]: 'A configuração da transferência de atendimento está fora do formato. Revise os destinos.',
  [HABILIDADE_TRANSFERIR_EQUIPE]: 'A configuração da transferência para equipe está fora do formato. Revise as equipes permitidas.',
  [HABILIDADE_TRANSFERIR_ATENDENTE]: 'A configuração da transferência para atendente está fora do formato. Revise os atendentes permitidos.',
  [HABILIDADE_CONCLUIR]: 'A configuração da conclusão de atendimento está fora do formato. Revise a pesquisa de satisfação.',
  [HABILIDADE_ATUALIZAR_CONTATO]: 'A configuração da atualização de contato está fora do formato. Revise os dados liberados.',
  [HABILIDADE_CRIAR_CARD]: 'A configuração de criar card no CRM está fora do formato. Revise o painel e as etapas.',
  [HABILIDADE_ALTERAR_CARD]: 'A configuração de mover card no CRM está fora do formato. Revise as etapas permitidas.',
  [HABILIDADE_RESULTADO_CARD]: 'A configuração de marcar o resultado do card está fora do formato. Revise os motivos de perda permitidos.',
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
