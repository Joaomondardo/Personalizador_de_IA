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
 * Ficam fora os que saem (`tom.exemplo`, `tom.formato`, `tom.notas`, `comportamento.descricao`), os derivados e os dados
 * da empresa (que são pedidos uma vez, em "Sobre a empresa", e não por agente). Alguns ainda não existem na configuração
 * (`identidade.saudacao`, `identidade.encerramento`, `horarios.*`): a pendência de publicação deles é da E4/E5.
 * Id novo entra pela C2 (dono: João) antes de entrar aqui.
 */
export const IDS_OBRIGAVEIS: readonly string[] = [
  'identidade.nome',
  'identidade.saudacao',
  'identidade.encerramento',
  'objetivo.descricao',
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

export function validarCatalogo(dados: { objetivos?: ObjetivoCatalogo[]; obrigatorios?: string[] }): ProblemaCatalogo[] {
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
  return problemas;
}
