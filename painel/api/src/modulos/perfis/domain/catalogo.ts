// Catálogo de agentes (E1.1). O agente do catálogo é o próprio perfil (`AgentProfile`), com três dados a mais:
// a situação no catálogo, os objetivos permitidos e os campos obrigatórios. Decisões de 18/12 (rodada 6).

export const SITUACOES_CATALOGO = ['RASCUNHO', 'PUBLICADO'] as const;
/** Só `PUBLICADO` aparece ao cliente para escolher. Separada de `ativo`: um modelo em rascunho continua servindo os agentes que já nasceram dele. */
export type SituacaoCatalogo = (typeof SITUACOES_CATALOGO)[number];

/** Objetivo que o cliente pode escolher para o agente (C1, `objetivosPermitidos`). A lista é definida pela Upp em cada agente do catálogo. */
export interface ObjetivoCatalogo {
  /** Letras minúsculas, números e hífen (até 40). Estável: o agente guarda o id escolhido. */
  id: string;
  titulo: string;
  descricao: string;
  /** Perguntas que ajudam o cliente a completar o objetivo. */
  perguntasGuia: string[];
  exemplos: string[];
}

/**
 * Ids da lista C2 (`docs/contratos/c2-lista-de-ids.md`) que podem ser marcados como obrigatórios num agente do catálogo.
 * Ficam fora os que saem (`tom.exemplo`, `tom.formato`, `tom.notas`, `comportamento.descricao`) e o texto curto do objetivo (`objetivo.descricao`: o obrigatório é a escolha, `objetivo.id`, DEV-364), os derivados e os dados
 * da empresa (que são pedidos uma vez, em "Sobre a empresa", e não por agente). Alguns ainda não existem na configuração
 * (`identidade.saudacao`, `identidade.encerramento`, `horarios.*`): a pendência de publicação deles é da E4/E5.
 * Id novo entra pela C2 (dono: João) antes de entrar aqui.
 */
export const IDS_OBRIGAVEIS: readonly string[] = [
  'identidade.nome',
  'identidade.saudacao',
  'identidade.encerramento',
  'objetivo.id',
  'horarios.faixas',
  'horarios.mensagemFora',
  'regras.conduta',
  'regras.cliente',
  'habilidades.ativas',
  'formatacao.modelo',
  'ia.provedorId',
  'ia.modelo',
  'conhecimento.bases',
];

/** Obrigatórios em todo agente (18/12): nome, saudação e horário. O encerramento é opcional e não entra aqui. */
export const OBRIGATORIOS_FIXOS: readonly string[] = ['identidade.nome', 'identidade.saudacao', 'horarios.faixas'];

/**
 * Card da base de conhecimento (E3, DEV-363; versão enxuta aprovada pelo João em 18/12, respostas item 53): o que o agente precisa
 * saber, guiado. O card é dado do agente do catálogo, não código por agente. O conteúdo entra como itens da base (texto, pergunta e
 * resposta, PDF, imagem e link), cada um marcado com o `id` do card. Arquivo nunca é obrigatório.
 */
export interface CardBase {
  /** Mesmo formato do id de objetivo. Estável: o item da base guarda o id do card. */
  id: string;
  titulo: string;
  /** "Para que serve": o que o agente faz com esse conhecimento. */
  paraQueServe: string;
  /** Exemplo de conteúdo (inventado, nunca dado real de cliente). */
  exemplo: string;
  /** O que preencher no card: os "campos principais", um por linha. */
  orientacoes: string[];
  /** Obrigatório bloqueia a publicação do agente enquanto não houver item pronto no card; recomendado não bloqueia. */
  obrigatorio: boolean;
}

/**
 * 3 a 4 cards por agente, de 1 a 3 obrigatórios (respostas, item 53). O mínimo só vale para o modelo publicado que TEM cards: perfil sem
 * cards (os de demonstração "Atendimento geral" e "Pré-vendas") continua publicável, sem base guiada. Decidido pelo João em 18/12.
 */
export const MAXIMO_CARDS = 4;
export const MINIMO_CARDS_PUBLICADO = 3;
export const MAXIMO_CARDS_OBRIGATORIOS = 3;
export const MAXIMO_ORIENTACOES_CARD = 10;

export const MAXIMO_OBJETIVOS = 20;
export const MAXIMO_ITENS_OBJETIVO = 10;
const ID_OBJETIVO = /^[a-z0-9][a-z0-9-]{0,39}$/;

export interface ProblemaCatalogo {
  campo: string;
  mensagem: string;
}

/** Os obrigatórios fixos sempre presentes, sem repetição, na ordem da lista C2. */
export function normalizarObrigatorios(obrigatorios: readonly string[]): string[] {
  const marcados = new Set([...OBRIGATORIOS_FIXOS, ...obrigatorios]);
  return IDS_OBRIGAVEIS.filter((id) => marcados.has(id));
}

export function validarCatalogo(dados: { objetivos?: ObjetivoCatalogo[]; obrigatorios?: string[]; cardsBase?: CardBase[]; situacaoCatalogo?: SituacaoCatalogo }): ProblemaCatalogo[] {
  const problemas: ProblemaCatalogo[] = [];
  for (const id of dados.obrigatorios ?? []) {
    if (!IDS_OBRIGAVEIS.includes(id)) problemas.push({ campo: 'obrigatorios', mensagem: `Campo "${id}" não está na lista C2 de campos obrigáveis.` });
  }
  const objetivos = dados.objetivos ?? [];
  if (objetivos.length > MAXIMO_OBJETIVOS) problemas.push({ campo: 'objetivos', mensagem: `Use no máximo ${MAXIMO_OBJETIVOS} objetivos.` });
  const vistos = new Set<string>();
  objetivos.forEach((o, i) => {
    if (!ID_OBJETIVO.test(o.id)) problemas.push({ campo: `objetivos.${i}.id`, mensagem: 'Use letras minúsculas, números e hífen (até 40).' });
    else if (vistos.has(o.id)) problemas.push({ campo: `objetivos.${i}.id`, mensagem: 'Já existe um objetivo com este id.' });
    vistos.add(o.id);
  });
  problemas.push(...validarCards(dados.cardsBase, dados.situacaoCatalogo));
  return problemas;
}

/** Cards ausentes no corpo não são conferidos (o PUT preserva os gravados). O mínimo de 3 e o de 1 obrigatório só valem para publicar com cards. */
export function validarCards(cards: CardBase[] | undefined, situacao: SituacaoCatalogo | undefined): ProblemaCatalogo[] {
  if (cards === undefined) return [];
  const problemas: ProblemaCatalogo[] = [];
  if (cards.length > MAXIMO_CARDS) problemas.push({ campo: 'cardsBase', mensagem: `Use no máximo ${MAXIMO_CARDS} cards da base por agente.` });
  const obrigatorios = cards.filter((c) => c.obrigatorio).length;
  if (obrigatorios > MAXIMO_CARDS_OBRIGATORIOS) problemas.push({ campo: 'cardsBase', mensagem: `Marque no máximo ${MAXIMO_CARDS_OBRIGATORIOS} cards como obrigatórios.` });
  if (situacao === 'PUBLICADO' && cards.length > 0 && (cards.length < MINIMO_CARDS_PUBLICADO || obrigatorios < 1)) {
    problemas.push({ campo: 'cardsBase', mensagem: `Para publicar no catálogo, o agente precisa de ${MINIMO_CARDS_PUBLICADO} a ${MAXIMO_CARDS} cards da base, com pelo menos 1 obrigatório.` });
  }
  const vistos = new Set<string>();
  cards.forEach((c, i) => {
    if (!ID_OBJETIVO.test(c.id)) problemas.push({ campo: `cardsBase.${i}.id`, mensagem: 'Use letras minúsculas, números e hífen (até 40).' });
    else if (vistos.has(c.id)) problemas.push({ campo: `cardsBase.${i}.id`, mensagem: 'Já existe um card com este id.' });
    vistos.add(c.id);
  });
  return problemas;
}

/** Lê os cards gravados (JSON), descartando o que não tem o formato esperado. */
export function lerCards(valor: unknown): CardBase[] {
  if (!Array.isArray(valor)) return [];
  const texto = (v: unknown) => (typeof v === 'string' ? v : '');
  return valor
    .filter((c): c is Record<string, unknown> => c !== null && typeof c === 'object' && typeof (c as Record<string, unknown>).id === 'string')
    .map((c) => ({
      id: texto(c.id),
      titulo: texto(c.titulo),
      paraQueServe: texto(c.paraQueServe),
      exemplo: texto(c.exemplo),
      orientacoes: Array.isArray(c.orientacoes) ? c.orientacoes.filter((o): o is string => typeof o === 'string') : [],
      obrigatorio: c.obrigatorio === true,
    }));
}
